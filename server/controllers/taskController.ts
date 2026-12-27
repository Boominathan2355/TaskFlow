import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import Task, { TaskPriority, TaskType } from '../models/Task';
import Project, { IProject } from '../models/Project';
import User, { IUser, UserRole } from '../models/User';
import Notification, { NotificationType } from '../models/Notification';
import ActivityLog from '../models/ActivityLog';
import {
  escapeTelegramHtml,
  isTelegramConfigured,
  sendTelegramNotifications,
} from '../services/telegramService';

const escapeRegex = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getProjectMemberRole = (project: IProject, userId: mongoose.Types.ObjectId): UserRole | null => {
  const member = project.members?.find((m) => m.user.toString() === userId.toString());
  return member?.role || null;
};

const canAccessProject = (project: IProject | null, user: IUser): boolean => {
  if (!project) return false;
  return (
    user.role === 'Admin' ||
    project.owner.toString() === user._id.toString() ||
    project.members?.some((m) => m.user.toString() === user._id.toString())
  );
};

const isProjectViewer = (project: IProject | null, user: IUser): boolean => {
  if (!project) return true;
  return user.role === 'Viewer' || getProjectMemberRole(project, user._id) === 'Viewer';
};

const getAppBaseUrl = (): string => {
  const explicit = (
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    ''
  ).trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const origins = (process.env.CLIENT_URL || '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const publicOrigin = origins.find((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(u));
  return publicOrigin || origins[0] || '';
};

const collectTelegramImageUrls = (
  fullTask: { description?: string; attachments?: Array<{ url?: string; filename?: string; mimeType?: string }> } | null,
  appBaseUrl: string,
  commentText?: string
): string[] => {
  const urls: string[] = [];
  const seen = new Set<string>();

  const addCandidate = (rawUrl: string): void => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    const resolved = trimmed.startsWith('/') && appBaseUrl.startsWith('https://')
      ? `${appBaseUrl}${trimmed}`
      : trimmed;
    if (!resolved.startsWith('https://')) return;
    if (seen.has(resolved)) return;
    seen.add(resolved);
    urls.push(resolved);
  };

  const extractMarkdownImages = (text?: string): void => {
    if (!text) return;
    const regex = /!\[[^\]]*\]\(([^)\s]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      addCandidate(match[1]);
    }
  };

  extractMarkdownImages(commentText);

  if (fullTask?.attachments) {
    for (const att of fullTask.attachments) {
      const isImage =
        att.mimeType?.startsWith('image/') ||
        /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(att.url || att.filename || '');
      if (isImage && att.url) {
        addCandidate(att.url);
      }
    }
  }

  extractMarkdownImages(fullTask?.description);

  return urls.slice(0, 10);
};

const getTaskQuery = (id: string): { _id: string } => ({ _id: id.toUpperCase() });

const createNotification = async (
  io: Server | undefined,
  recipient: mongoose.Types.ObjectId | string,
  type: NotificationType,
  title: string,
  message: string,
  relatedTask: string,
  relatedProject: mongoose.Types.ObjectId | string,
  commentText?: string
): Promise<void> => {
  try {
    const notification = await Notification.create({
      recipient,
      type,
      title,
      message,
      relatedTask,
      relatedProject,
    });

    if (io) {
      io.to(`user_${recipient.toString()}`).emit('new_notification', notification);
    }

    if (isTelegramConfigured()) {
      void Promise.all([
        User.findById(recipient).select('telegramChatId'),
        Task.findById(relatedTask)
          .populate('project', 'title')
          .populate('assignedTo', 'name'),
      ])
        .then(async ([recipientUser, fullTask]) => {
          if (!recipientUser?.telegramChatId) return;
          const appBaseUrl = getAppBaseUrl();
          const taskUrl = `${appBaseUrl}/projects/${relatedProject.toString()}/tasks/${relatedTask}`;
          const buttons = appBaseUrl.startsWith('https://')
            ? [{ text: 'View Task', url: taskUrl }]
            : undefined;

          const lines: string[] = [
            `<b>${escapeTelegramHtml(title)}</b>`,
            escapeTelegramHtml(message),
          ];

          if (fullTask) {
            const projTitle =
              typeof fullTask.project === 'object' && fullTask.project && 'title' in fullTask.project
                ? String((fullTask.project as { title?: string }).title || '')
                : '';
            const assignees = Array.isArray(fullTask.assignedTo)
              ? fullTask.assignedTo
                  .map((u) => (typeof u === 'object' && u && 'name' in u ? String((u as { name?: string }).name || '') : ''))
                  .filter(Boolean)
                  .join(', ')
              : '';

            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const formatDueDate = (d: Date): string => {
              const dt = new Date(d);
              const day = String(dt.getUTCDate()).padStart(2, '0');
              const mon = months[dt.getUTCMonth()];
              return `${day}-${mon}-${dt.getUTCFullYear()}`;
            };

            const safeTaskHref = escapeTelegramHtml(taskUrl).replace(/"/g, '&quot;');
            lines.push('');
            lines.push(
              appBaseUrl
                ? `<b>Ticket:</b> <a href="${safeTaskHref}">${escapeTelegramHtml(fullTask._id)}</a>`
                : `<b>Ticket:</b> ${escapeTelegramHtml(fullTask._id)}`
            );
            if (projTitle) lines.push(`<b>Project:</b> ${escapeTelegramHtml(projTitle)}`);
            lines.push(`<b>Title:</b> ${escapeTelegramHtml(fullTask.title)}`);
            lines.push(`<b>Status:</b> ${escapeTelegramHtml(fullTask.stage)}`);
            lines.push(`<b>Priority:</b> ${escapeTelegramHtml(fullTask.priority)}`);
            lines.push(`<b>Type:</b> ${escapeTelegramHtml(fullTask.type)}`);
            if (assignees) lines.push(`<b>Assignee:</b> ${escapeTelegramHtml(assignees)}`);
            if (fullTask.dueDate) {
              lines.push(`<b>Due Date:</b> ${formatDueDate(fullTask.dueDate)}`);
            }
            if (fullTask.description) {
              const desc =
                fullTask.description.length > 800
                  ? `${fullTask.description.slice(0, 800)}...`
                  : fullTask.description;
              lines.push(`\n<b>Description:</b>\n${escapeTelegramHtml(desc)}`);
            }
          }

          if (commentText) {
            const snippet =
              commentText.length > 800 ? `${commentText.slice(0, 800)}...` : commentText;
            lines.push(`\n<b>Comment:</b>\n${escapeTelegramHtml(snippet)}`);
          }

          const imageUrls = collectTelegramImageUrls(fullTask, appBaseUrl, commentText);

          const sendResult = await sendTelegramNotifications({
            chat_ids: [recipientUser.telegramChatId],
            message: lines.join('\n').slice(0, 4096),
            buttons,
            ...(imageUrls.length === 1 ? { image_url: imageUrls[0] } : {}),
            ...(imageUrls.length >= 2 ? { image_urls: imageUrls } : {}),
          });

          if (sendResult.sent === 0 && sendResult.failed.length > 0 && imageUrls.length > 0) {
            await sendTelegramNotifications({
              chat_ids: [recipientUser.telegramChatId],
              message: lines.join('\n').slice(0, 4096),
              buttons,
            });
          }
        })
        .catch((err) => {
          console.error('Telegram notification dispatch failed:', err instanceof Error ? err.message : 'unknown');
        });
    }
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};

const createActivityLog = async (
  io: Server | undefined,
  project: mongoose.Types.ObjectId | string,
  task: string,
  user: mongoose.Types.ObjectId,
  action: string,
  description: string,
  metadata: Record<string, unknown> = {}
): Promise<void> => {
  try {
    const log = await ActivityLog.create({
      project,
      task,
      user,
      action,
      description,
      metadata,
    });

    if (io) {
      io.to(project.toString()).emit('new_activity', log);
    }
  } catch (error) {
    console.error('Error creating activity log:', error);
  }
};

export const getProjectTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!canAccessProject(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
      return;
    }

    if (
      project.status !== 'Active' &&
      project.owner.toString() !== req.user!._id.toString() &&
      req.user!.role !== 'Admin'
    ) {
      res.status(403).json({ error: 'Access denied. This project is not active.' });
      return;
    }

    const tasks = await Task.find({ project: projectId })
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json({ tasks });
  } catch (error) {
    console.error('Get tasks error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getMyTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    const tasks = await Task.find({ assignedTo: req.user!._id })
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('project', 'title keyPrefix')
      .sort({ dueDate: 1, createdAt: -1 });

    res.json({ tasks });
  } catch (error) {
    console.error('Get my tasks error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getTaskById = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const task = await Task.findOne(getTaskQuery(id))
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar')
      .populate('project');

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project._id);
    if (!project || !canAccessProject(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
      return;
    }

    if (
      project.status !== 'Active' &&
      project.owner.toString() !== req.user!._id.toString() &&
      req.user!.role !== 'Admin'
    ) {
      res.status(403).json({ error: 'Access denied. This project is not active.' });
      return;
    }

    res.json({ task });
  } catch (error) {
    console.error('Get task error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const createTask = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, projectId, stage, priority, dueDate, assignedTo, type } =
      req.body as {
        title?: string;
        description?: string;
        projectId?: string;
        stage?: string;
        priority?: TaskPriority;
        dueDate?: string | null;
        assignedTo?: string[];
        type?: TaskType;
      };

    if (!title || !projectId) {
      res.status(400).json({ error: 'Title and project are required' });
      return;
    }

    const project = await Project.findById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!canAccessProject(project, req.user!) || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers cannot create tasks in this project.' });
      return;
    }

    project.taskCounter = (project.taskCounter || 0) + 1;
    await project.save();

    const taskNumber = project.taskCounter.toString().padStart(3, '0');
    const taskKey = `${project.keyPrefix || 'T'}-${taskNumber}`;

    const task = new Task({
      _id: taskKey,
      title,
      description: description || '',
      project: projectId,
      stage: stage || project.workflowStages[0] || 'Backlog',
      priority: priority || 'Medium',
      type: type || 'Task',
      dueDate: dueDate || null,
      assignedTo: assignedTo || [],
      createdBy: req.user!._id,
    });

    await task.save();
    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;

    await createActivityLog(
      io,
      projectId,
      task._id,
      req.user!._id,
      'task_created',
      `${req.user!.name} created task "${title}"`
    );

    if (assignedTo && assignedTo.length > 0) {
      for (const userId of assignedTo) {
        if (userId !== req.user!._id.toString()) {
          await createNotification(
            io,
            userId,
            'task_assigned',
            'New Task Assigned',
            `You have been assigned to "${title}" by ${req.user!.name}`,
            task._id,
            projectId
          );
        }
      }
    }

    io?.to(projectId).emit('task_created', { task, projectId });
    io?.emit('dashboard_update');

    res.status(201).json({
      message: 'Task created successfully',
      task,
    });
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const updateTask = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, stage, priority, dueDate, assignedTo } = req.body as {
      title?: string;
      description?: string;
      stage?: string;
      priority?: TaskPriority;
      dueDate?: Date | null;
      assignedTo?: string[];
    };
    const id = String(req.params.id);

    const task = await Task.findOne(getTaskQuery(id)).populate('project');
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project._id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const hasAccess = canAccessProject(project, req.user!);
    if (!hasAccess || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers cannot update tasks.' });
      return;
    }

    const oldStage = task.stage;
    const oldAssignees = task.assignedTo.map((uid) => uid.toString());

    if (title) task.title = title;
    if (description !== undefined) task.description = description;
    if (stage) task.stage = stage;
    if (priority) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (assignedTo !== undefined) {
      task.assignedTo = assignedTo.map((uid) => new mongoose.Types.ObjectId(uid));
    }

    await task.save();
    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;

    if (stage && stage !== oldStage) {
      await createActivityLog(
        io,
        task.project._id,
        task._id,
        req.user!._id,
        'task_moved',
        `${req.user!.name} moved "${task.title}" from ${oldStage} to ${stage}`,
        { oldStage, newStage: stage }
      );
    } else {
      await createActivityLog(
        io,
        task.project._id,
        task._id,
        req.user!._id,
        'task_updated',
        `${req.user!.name} updated task "${task.title}"`
      );
    }

    const newAssignees = assignedTo
      ? assignedTo.filter((uid) => !oldAssignees.includes(uid))
      : [];

    if (newAssignees.length > 0) {
      for (const userId of newAssignees) {
        const assignedUser = await User.findById(userId);
        if (assignedUser) {
          await createActivityLog(
            io,
            task.project._id,
            task._id,
            req.user!._id,
            'task_assigned',
            `${req.user!.name} assigned ${assignedUser.name} to "${task.title}"`,
            { assignedUserId: userId, assignedUserName: assignedUser.name }
          );

          if (userId !== req.user!._id.toString()) {
            await createNotification(
              io,
              userId,
              'task_assigned',
              'New Task Assigned',
              `You have been assigned to "${task.title}" by ${req.user!.name} (${req.user!.role})`,
              task._id,
              task.project._id
            );
          }
        }
      }
    }

    const updateRecipients = new Set<string>();
    updateRecipients.add(req.user!._id.toString());
    for (const u of task.assignedTo) {
      const uid = typeof u === 'object' && '_id' in u ? u._id.toString() : String(u);
      if (!newAssignees.includes(uid)) {
        updateRecipients.add(uid);
      }
    }
    const creatorId =
      typeof task.createdBy === 'object' && '_id' in task.createdBy
        ? task.createdBy._id.toString()
        : String(task.createdBy);
    if (creatorId && !newAssignees.includes(creatorId)) {
      updateRecipients.add(creatorId);
    }
    if (Array.isArray(task.watchers)) {
      for (const w of task.watchers) {
        const wid = typeof w === 'object' && '_id' in w ? w._id.toString() : String(w);
        if (!newAssignees.includes(wid)) {
          updateRecipients.add(wid);
        }
      }
    }

    const updateSummary =
      stage && stage !== oldStage
        ? `${req.user!.name} moved "${task.title}" from ${oldStage} to ${stage}`
        : `${req.user!.name} updated "${task.title}"`;

    for (const recipientId of updateRecipients) {
      await createNotification(
        io,
        recipientId,
        'task_updated',
        'Task Updated',
        updateSummary,
        task._id,
        task.project._id
      );
    }

    io?.to(task.project._id.toString()).emit('task_updated', {
      task,
      projectId: task.project._id,
    });
    io?.emit('dashboard_update');

    res.json({
      message: 'Task updated successfully',
      task,
    });
  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const deleteTask = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const task = await Task.findOne(getTaskQuery(id));

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const userId = req.user!._id.toString();
    const isProjectOwner = project.owner.toString() === userId;
    const projectMember = project.members.find((m) => m.user.toString() === userId);
    const isProjectAdmin = projectMember?.role === 'Admin';
    const isTaskCreator = task.createdBy.toString() === userId;
    const isGlobalAdmin = req.user!.role === 'Admin';

    if (isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers cannot delete tasks.' });
      return;
    }

    if (!isProjectOwner && !isProjectAdmin && !isTaskCreator && !isGlobalAdmin) {
      res
        .status(403)
        .json({ error: 'Access denied. You do not have permission to delete this task.' });
      return;
    }

    const io = req.app.get('io') as Server | undefined;

    await createActivityLog(
      io,
      task.project,
      task._id,
      req.user!._id,
      'task_deleted',
      `${req.user!.name} deleted task "${task.title}"`
    );

    await Task.findByIdAndDelete(task._id);

    io?.to(task.project.toString()).emit('task_deleted', {
      taskId: task._id,
      projectId: task.project,
    });
    io?.emit('dashboard_update');

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const addComment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { text } = req.body as { text?: string };
    const id = String(req.params.id);

    if (!text) {
      res.status(400).json({ error: 'Comment text is required' });
      return;
    }

    const task = await Task.findOne(getTaskQuery(id));
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project);
    if (!canAccessProject(project, req.user!) || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers cannot add comments.' });
      return;
    }

    task.comments.push({
      text,
      author: req.user!._id,
      createdAt: new Date(),
    });
    await task.save();
    await task.populate('comments.author', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;

    await createActivityLog(
      io,
      task.project,
      task._id,
      req.user!._id,
      'comment_added',
      `${req.user!.name} commented on "${task.title}"`
    );

    const notifyUsers = Array.from(
      new Set(
        [...task.assignedTo, task.createdBy, ...(task.watchers || []), req.user!._id]
          .filter(Boolean)
          .map((id) => id.toString())
      )
    );

    for (const userId of notifyUsers) {
      await createNotification(
        io,
        userId,
        'comment_added',
        'New Comment',
        `${req.user!.name} commented on "${task.title}"`,
        task._id,
        task.project,
        text
      );
    }

    const mentionRegex = /@(\w+)/g;
    const mentions: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = mentionRegex.exec(text)) !== null) {
      mentions.push(match[1]);
    }

    if (mentions.length > 0) {
      const mentionedUsers = await User.find({
        name: { $regex: mentions.map((m) => `^${escapeRegex(m)}`).join('|'), $options: 'i' },
      });

      for (const mentionedUser of mentionedUsers) {
        const alreadyNotified = notifyUsers.some(
          (uid) => uid.toString() === mentionedUser._id.toString()
        );
        if (mentionedUser._id.toString() !== req.user!._id.toString() && !alreadyNotified) {
          await createNotification(
            io,
            mentionedUser._id,
            'mention',
            'You were mentioned',
            `${req.user!.name} mentioned you in a comment on "${task.title}"`,
            task._id,
            task.project,
            text
          );
        }
      }
    }

    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');

    io?.to(task.project.toString()).emit('task_updated', { task, projectId: task.project });

    res.json({
      message: 'Comment added successfully',
      task,
      comment: task.comments[task.comments.length - 1],
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const deleteComment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { taskId, commentId } = req.params;
    const task = await Task.findOne(getTaskQuery(String(taskId)));

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const commentIndex = task.comments.findIndex(
      (c) => c._id?.toString() === commentId
    );
    if (commentIndex === -1) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }

    const comment = task.comments[commentIndex];
    if (
      comment.author?.toString() !== req.user!._id.toString() &&
      req.user!.role !== 'Admin'
    ) {
      res.status(403).json({ error: 'Access denied. Only comment author can delete.' });
      return;
    }

    task.comments.splice(commentIndex, 1);
    await task.save();

    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');
    await task.populate('comments.author', 'name email avatar');

    res.json({
      message: 'Comment deleted successfully',
      task,
    });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const addAttachment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { filename, url, mimeType, size } = req.body as {
      filename?: string;
      url?: string;
      mimeType?: string;
      size?: number;
    };
    const id = String(req.params.id);

    if (!filename || !url) {
      res.status(400).json({ error: 'Filename and URL are required' });
      return;
    }

    const task = await Task.findOne(getTaskQuery(id));
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project);
    if (!canAccessProject(project, req.user!) || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers have read-only access.' });
      return;
    }

    task.attachments.push({
      filename,
      url,
      mimeType: mimeType || 'application/octet-stream',
      size: size || 0,
      uploadedBy: req.user!._id,
      uploadedAt: new Date(),
    });
    await task.save();

    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');
    await task.populate('comments.author', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;

    const attachmentRecipients = new Set<string>();
    attachmentRecipients.add(req.user!._id.toString());
    for (const u of task.assignedTo || []) {
      const uid = typeof u === 'object' && '_id' in u ? u._id.toString() : String(u);
      attachmentRecipients.add(uid);
    }
    const taskCreatorId =
      typeof task.createdBy === 'object' && '_id' in task.createdBy
        ? task.createdBy._id.toString()
        : String(task.createdBy);
    if (taskCreatorId) {
      attachmentRecipients.add(taskCreatorId);
    }
    for (const w of task.watchers || []) {
      const wid = typeof w === 'object' && '_id' in w ? w._id.toString() : String(w);
      attachmentRecipients.add(wid);
    }
    for (const recipientId of attachmentRecipients) {
      await createNotification(
        io,
        recipientId,
        'task_updated',
        'Attachment Added',
        `${req.user!.name} added "${filename}" to "${task.title}"`,
        task._id,
        task.project
      );
    }

    io?.to(task.project.toString()).emit('task_updated', { task, projectId: task.project });

    res.json({
      message: 'Attachment added successfully',
      task,
      attachment: task.attachments[task.attachments.length - 1],
    });
  } catch (error) {
    console.error('Add attachment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const toggleVote = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const task = await Task.findOne(getTaskQuery(id));

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project);
    if (!canAccessProject(project, req.user!) || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers have read-only access.' });
      return;
    }

    const voteIndex = task.votes.findIndex((uid) => uid.toString() === req.user!._id.toString());
    const hasVoted = voteIndex > -1;

    if (hasVoted) {
      task.votes.splice(voteIndex, 1);
    } else {
      task.votes.push(req.user!._id);
    }

    await task.save();
    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');
    await task.populate('comments.author', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;
    io?.to(task.project.toString()).emit('task_updated', { task, projectId: task.project });

    res.json({
      message: hasVoted ? 'Vote removed' : 'Vote added',
      task,
    });
  } catch (error) {
    console.error('Toggle vote error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const toggleWatch = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const task = await Task.findOne(getTaskQuery(id));

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const project = await Project.findById(task.project);
    if (!canAccessProject(project, req.user!) || isProjectViewer(project, req.user!)) {
      res.status(403).json({ error: 'Access denied. Viewers have read-only access.' });
      return;
    }

    const watchIndex = task.watchers.findIndex(
      (uid) => uid.toString() === req.user!._id.toString()
    );
    const isWatching = watchIndex > -1;

    if (isWatching) {
      task.watchers.splice(watchIndex, 1);
    } else {
      task.watchers.push(req.user!._id);
    }

    await task.save();
    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');
    await task.populate('comments.author', 'name email avatar');

    const io = req.app.get('io') as Server | undefined;
    io?.to(task.project.toString()).emit('task_updated', { task, projectId: task.project });

    res.json({
      message: isWatching ? 'Stopped watching' : 'Started watching',
      task,
    });
  } catch (error) {
    console.error('Toggle watch error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const searchTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawQuery = typeof req.query.query === 'string' ? req.query.query.trim() : '';
    if (!rawQuery) {
      res.json({ tasks: [] });
      return;
    }

    let allowedProjectIds: mongoose.Types.ObjectId[] = [];

    if (req.user!.role !== 'Admin') {
      const projects = await Project.find({
        $or: [{ owner: req.user!._id }, { 'members.user': req.user!._id }],
      }).select('_id');
      allowedProjectIds = projects.map((p) => p._id);

      if (allowedProjectIds.length === 0) {
        res.json({ tasks: [] });
        return;
      }
    }

    const safePattern = escapeRegex(rawQuery);
    const searchCriteria: Record<string, unknown> = {
      $or: [
        { title: { $regex: safePattern, $options: 'i' } },
        { _id: { $regex: safePattern, $options: 'i' } },
      ],
    };

    if (req.user!.role !== 'Admin') {
      searchCriteria.project = { $in: allowedProjectIds };
    }

    const tasks = await Task.find(searchCriteria)
      .populate('project', 'title keyPrefix')
      .limit(10)
      .sort({ updatedAt: -1 });

    res.json({ tasks });
  } catch (error) {
    console.error('Search tasks error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
