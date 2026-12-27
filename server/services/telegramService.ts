import crypto from 'crypto';

export interface TelegramBotProfile {
  id: number;
  name: string;
  username: string;
  first_name?: string;
  last_name?: string;
}

export interface ConnectResponse {
  url: string;
  bot: TelegramBotProfile;
}

export interface TelegramButton {
  text: string;
  url: string;
}

export interface SendNotificationsParams {
  chat_ids: number[];
  message: string;
  image_url?: string;
  image_urls?: string[];
  buttons?: TelegramButton[];
}

export interface SendNotificationsResult {
  sent: number;
  failed: number[];
}

export interface SendApprovalParams {
  chat_id: number;
  code: string;
  message: string;
  accept_text?: string;
  decline_text?: string;
}

const getBotServerConfig = (): { baseUrl: string; secret: string } => {
  const baseUrl = (process.env.TELEGRAM_BOT_SERVER_URL || '').replace(/\/+$/, '');
  const secret = process.env.TELEGRAM_BACKEND_SECRET || '';
  if (!baseUrl || !secret) {
    throw new Error('Telegram bot server is not configured');
  }
  return { baseUrl, secret };
};

export const isTelegramConfigured = (): boolean => {
  return Boolean(process.env.TELEGRAM_BOT_SERVER_URL && process.env.TELEGRAM_BACKEND_SECRET);
};

export const verifyApiKeyConstantTime = (providedKey: string | undefined): boolean => {
  const expected = process.env.TELEGRAM_BACKEND_SECRET;
  if (!providedKey || !expected) return false;

  const providedHash = crypto.createHash('sha256').update(providedKey).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
};

export const escapeTelegramHtml = (value: string): string => {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};

export const generateTelegramCode = (prefix = '', maxLength = 32): string => {
  const raw = crypto.randomBytes(32).toString('base64url');
  const combined = prefix ? `${prefix}${raw}` : raw;
  return combined.slice(0, maxLength);
};

export const connectTelegramBot = async (code: string): Promise<ConnectResponse> => {
  const { baseUrl, secret } = getBotServerConfig();
  const res = await fetch(`${baseUrl}/webhook/be/connect`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': secret,
    },
    body: JSON.stringify({ code }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Bot server returned ${res.status}`);
  }

  return (await res.json()) as ConnectResponse;
};

export const sendTelegramNotifications = async (
  params: SendNotificationsParams
): Promise<SendNotificationsResult> => {
  const { baseUrl, secret } = getBotServerConfig();

  if (params.image_url && params.image_urls) {
    throw new Error('Cannot specify both image_url and image_urls');
  }

  const validChatIds = params.chat_ids.filter((id) => Number.isInteger(id));
  if (validChatIds.length === 0) {
    return { sent: 0, failed: [] };
  }

  const totalResult: SendNotificationsResult = { sent: 0, failed: [] };

  // Chunk into batches of <= 100 and send sequentially
  for (let i = 0; i < validChatIds.length; i += 100) {
    const chunk = validChatIds.slice(i, i + 100);
    const payload: Record<string, unknown> = {
      chat_ids: chunk,
      message: params.message.slice(0, 4096),
    };

    if (params.image_url) {
      payload.image_url = params.image_url;
    } else if (params.image_urls && params.image_urls.length >= 2) {
      payload.image_urls = params.image_urls.slice(0, 10);
    }

    if (params.buttons && params.buttons.length > 0) {
      payload.buttons = params.buttons.map((b) => ({ text: b.text, url: b.url }));
    }

    const res = await fetch(`${baseUrl}/webhook/be/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Bot server returned ${res.status}`);
    }

    const result = (await res.json()) as SendNotificationsResult;
    totalResult.sent += result.sent || 0;
    if (Array.isArray(result.failed)) {
      totalResult.failed.push(...result.failed);
    }
  }

  return totalResult;
};

export const sendTelegramApproval = async (
  params: SendApprovalParams
): Promise<{ sent: boolean }> => {
  const { baseUrl, secret } = getBotServerConfig();
  const payload: Record<string, unknown> = {
    chat_id: params.chat_id,
    code: params.code,
    message: params.message.slice(0, 4096),
  };

  if (params.accept_text?.trim()) {
    payload.accept_text = params.accept_text.trim().slice(0, 64);
  }
  if (params.decline_text?.trim()) {
    payload.decline_text = params.decline_text.trim().slice(0, 64);
  }

  const res = await fetch(`${baseUrl}/webhook/be/approval`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': secret,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Bot server returned ${res.status}`);
  }

  return (await res.json()) as { sent: boolean };
};
