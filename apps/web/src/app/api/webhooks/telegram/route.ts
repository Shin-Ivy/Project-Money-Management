import { timingSafeEqual } from 'node:crypto';
import { webhookCallback } from 'grammy';
import { jsonError } from '@/lib/http';
import { createTelegramBot } from '@/lib/telegram/bot';

let cachedBot: ReturnType<typeof createTelegramBot> | null = null;

function getBot() {
  if (!cachedBot) {
    cachedBot = createTelegramBot();
  }
  return cachedBot;
}

function isValidSecretToken(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secretHeader = request.headers.get('x-telegram-bot-api-secret-token');
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!isValidSecretToken(secretHeader, expectedSecret)) {
    return jsonError('Invalid Telegram webhook secret token', 401);
  }

  const handler = webhookCallback(getBot(), 'std/http');
  return handler(request);
}
