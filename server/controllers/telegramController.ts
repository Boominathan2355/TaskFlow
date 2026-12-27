import { Request, Response, NextFunction } from 'express';
import TelegramCode from '../models/TelegramCode';
import User from '../models/User';
import Task from '../models/Task';
import Notification from '../models/Notification';
import {
  connectTelegramBot,
  escapeTelegramHtml,
  generateTelegramCode,
  isTelegramConfigured,
  sendTelegramApproval,
  verifyApiKeyConstantTime,
} from '../services/telegramService';
import { Server } from 'socket.io';

const CODE_REGEX = /^[A-Za-z0-9_-]{1,64}$/;
const APPROVAL_CODE_REGEX = /^[A-Za-z0-9_-]{1,56}$/;

const getUnsupportedFields = (body: Record<string, unknown>, allowed: string[]): string[] => {
  return Object.keys(body).filter((k) => !allowed.includes(k));
};

export const verifyBotApiKey = (req: Request, res: Response, next: NextFunction): void => {
  const apiKey = req.header('X-Api-Key');
  if (!verifyApiKeyConstantTime(apiKey)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
};

export const webhookRegister = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'request body must be a JSON object' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const unsupported = getUnsupportedFields(body, ['code', 'chat_id', 'response']);
    if (unsupported.length > 0) {
      res.status(400).json({ error: `unsupported fields: ${unsupported.join(', ')}` });
      return;
    }

    const { code, chat_id, response } = body;

    if (typeof code !== 'string' || !CODE_REGEX.test(code)) {
      res.status(400).json({ error: 'invalid code' });
      return;
    }

    if (typeof chat_id !== 'number' || !Number.isInteger(chat_id)) {
      res.status(400).json({ error: 'chat_id must be an integer' });
      return;
    }

    if (response !== 'accept' && response !== 'decline') {
      res.status(400).json({ error: 'response must be accept or decline' });
      return;
    }

    const record = await TelegramCode.findOne({ code, type: 'connect' });
    if (!record) {
      res.status(404).json({ error: 'code not found' });
      return;
    }

    if (record.used || record.expiresAt.getTime() <= Date.now()) {
      res.status(410).json({ error: 'code expired or already used' });
      return;
    }

    record.used = true;
    record.usedAt = new Date();
    record.decision = response;
    record.chatId = chat_id;
    await record.save();

    if (response === 'accept') {
      const existingOwner = await User.findOne({
        telegramChatId: chat_id,
        _id: { $ne: record.user },
      });
      if (existingOwner) {
        res.status(409).json({ error: 'telegram chat already linked to another account' });
        return;
      }

      await User.findByIdAndUpdate(record.user, {
        telegramChatId: chat_id,
        telegramConnectedAt: new Date(),
      });

      const io = req.app.get('io') as Server | undefined;
      io?.to(`user_${record.user.toString()}`).emit('telegram_connected', { connected: true });
    }

    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Telegram register webhook error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'internal server error' });
  }
};

export const webhookDecision = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'request body must be a JSON object' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const unsupported = getUnsupportedFields(body, ['chat_id', 'code', 'response']);
    if (unsupported.length > 0) {
      res.status(400).json({ error: `unsupported fields: ${unsupported.join(', ')}` });
      return;
    }

    const { chat_id, code, response } = body;

    if (typeof chat_id !== 'number' || !Number.isInteger(chat_id)) {
      res.status(400).json({ error: 'chat_id must be an integer' });
      return;
    }

    if (typeof code !== 'string' || !APPROVAL_CODE_REGEX.test(code)) {
      res.status(400).json({ error: 'invalid code' });
      return;
    }

    if (response !== 'accept' && response !== 'decline') {
      res.status(400).json({ error: 'response must be accept or decline' });
      return;
    }

    const record = await TelegramCode.findOne({ code, type: 'approval' });
    if (!record) {
      res.status(404).json({ error: 'code not found' });
      return;
    }

    if (record.used || record.expiresAt.getTime() <= Date.now()) {
      res.status(410).json({ error: 'code expired or already used' });
      return;
    }

    if (record.chatId !== chat_id) {
      res.status(422).json({ error: 'code does not match chat' });
      return;
    }

    record.used = true;
    record.usedAt = new Date();
    record.decision = response;
    await record.save();

    const metadata = (record.metadata || {}) as {
      taskId?: string;
      projectId?: string;
      acceptStage?: string;
      declineStage?: string;
      requestedBy?: string;
    };

    const io = req.app.get('io') as Server | undefined;

    if (metadata.taskId) {
      const task = await Task.findById(metadata.taskId);
      if (task) {
        const nextStage = response === 'accept' ? metadata.acceptStage : metadata.declineStage;
        if (nextStage) {
          task.stage = nextStage;
        }
        task.comments.push({
          text: `Telegram approval response: **${response.toUpperCase()}**`,
          author: record.user,
          createdAt: new Date(),
        });
        await task.save();
        await task.populate('assignedTo', 'name email avatar');
        await task.populate('createdBy', 'name email avatar');
        await task.populate('comments.author', 'name email avatar');

        io?.to(task.project.toString()).emit('task_updated', {
          task,
          projectId: task.project,
        });
      }
    }

    if (metadata.requestedBy) {
      const notification = await Notification.create({
        recipient: metadata.requestedBy,
        type: 'task_updated',
        title: `Approval ${response === 'accept' ? 'Accepted' : 'Declined'}`,
        message: `Telegram approval request was ${response}ed.`,
        relatedTask: metadata.taskId,
        relatedProject: metadata.projectId,
      });
      io?.to(`user_${metadata.requestedBy}`).emit('new_notification', notification);
    }

    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Telegram decision webhook error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'internal server error' });
  }
};

export const getStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id).select('telegramChatId telegramConnectedAt');
    res.json({
      configured: isTelegramConfigured(),
      connected: Boolean(user?.telegramChatId),
      connectedAt: user?.telegramConnectedAt || null,
    });
  } catch (error) {
    console.error('Get Telegram status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const createConnectLink = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!isTelegramConfigured()) {
      res.status(503).json({ error: 'Telegram integration is not configured on the server' });
      return;
    }

    // Invalidate any previous unused connect codes for this user
    await TelegramCode.updateMany(
      { user: req.user!._id, type: 'connect', used: false },
      { used: true, usedAt: new Date() }
    );

    const code = generateTelegramCode('', 32);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await TelegramCode.create({
      code,
      type: 'connect',
      user: req.user!._id,
      expiresAt,
    });

    try {
      const botData = await connectTelegramBot(code);
      res.json({
        url: botData.url,
        bot: botData.bot,
        expiresAt,
      });
    } catch (botError) {
      await TelegramCode.deleteOne({ code });
      const msg = botError instanceof Error ? botError.message : 'Telegram unavailable';
      res.status(502).json({ error: msg });
    }
  } catch (error) {
    console.error('Create Telegram connect link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const disconnect = async (req: Request, res: Response): Promise<void> => {
  try {
    await User.findByIdAndUpdate(req.user!._id, {
      telegramChatId: null,
      telegramConnectedAt: null,
    });
    res.json({ message: 'Telegram disconnected successfully', connected: false });
  } catch (error) {
    console.error('Disconnect Telegram error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const linkChatId = async (req: Request, res: Response): Promise<void> => {
  try {
    const { chatId } = req.body as { chatId?: number | string };
    const parsed = typeof chatId === 'string' ? Number(chatId.trim()) : chatId;

    if (typeof parsed !== 'number' || !Number.isInteger(parsed) || parsed <= 0) {
      res.status(400).json({ error: 'chatId must be a valid positive integer' });
      return;
    }

    const existingOwner = await User.findOne({
      telegramChatId: parsed,
      _id: { $ne: req.user!._id },
    });
    if (existingOwner) {
      res.status(409).json({ error: 'This Telegram chat ID is already linked to another account' });
      return;
    }

    const updated = await User.findByIdAndUpdate(
      req.user!._id,
      { telegramChatId: parsed, telegramConnectedAt: new Date() },
      { new: true }
    ).select('telegramChatId telegramConnectedAt');

    res.json({
      connected: Boolean(updated?.telegramChatId),
      connectedAt: updated?.telegramConnectedAt || null,
    });
  } catch (error) {
    console.error('Manual link Telegram error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const sendApprovalRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!isTelegramConfigured()) {
      res.status(503).json({ error: 'Telegram integration is not configured on the server' });
      return;
    }

    const { targetUserId, message, taskId, projectId, acceptText, declineText, acceptStage, declineStage } =
      req.body as {
        targetUserId?: string;
        message?: string;
        taskId?: string;
        projectId?: string;
        acceptText?: string;
        declineText?: string;
        acceptStage?: string;
        declineStage?: string;
      };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    const targetUser = await User.findById(targetUserId || req.user!._id);
    if (!targetUser || !targetUser.telegramChatId) {
      res.status(400).json({ error: 'Target user has not connected Telegram' });
      return;
    }

    const code = generateTelegramCode('aprv_', 40);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await TelegramCode.create({
      code,
      type: 'approval',
      user: targetUser._id,
      chatId: targetUser.telegramChatId,
      expiresAt,
      metadata: {
        taskId,
        projectId,
        acceptStage,
        declineStage,
        requestedBy: req.user!._id.toString(),
      },
    });

    try {
      await sendTelegramApproval({
        chat_id: targetUser.telegramChatId,
        code,
        message: escapeTelegramHtml(message.trim()),
        accept_text: acceptText,
        decline_text: declineText,
      });

      res.json({ sent: true, expiresAt });
    } catch (botError) {
      await TelegramCode.deleteOne({ code });
      const msg = botError instanceof Error ? botError.message : 'Telegram rejected message';
      res.status(502).json({ error: msg });
    }
  } catch (error) {
    console.error('Send Telegram approval error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
