import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Update } from 'grammy/types';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { POST as pairCodeHandler } from '@/app/api/telegram/pair-code/route';
import { GET as transactionsGetHandler } from '@/app/api/transactions/route';
import { POST as webhookPostHandler } from '@/app/api/webhooks/telegram/route';
import { telegramPairingCodes } from '@/db/schema';
import { setLlmAdapterOverride } from '@/lib/ai-parser';
import { setR2AdapterOverride } from '@/lib/r2';
import { createTelegramBot } from '@/lib/telegram/bot';
import { setupTestDb, type TestDbHandle } from './test-db';

interface CapturedTelegramCall {
  method: string;
  payload: Record<string, unknown>;
}

function jsonRequest(url: string, method: string, body?: unknown, token?: string): Request {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Milestone 3: Telegram Bot Integration (grammY Webhook)', () => {
  let handle: TestDbHandle;
  let token: string;
  let calls: CapturedTelegramCall[];
  let visionSpy: ReturnType<typeof vi.fn>;
  let sampleJpeg: Buffer;
  let bot: ReturnType<typeof createTelegramBot>;

  const TELEGRAM_USER_ID = 987654321;
  const TELEGRAM_CHAT_ID = 987654321;

  function makeMessageUpdate(
    updateId: number,
    fields: Record<string, unknown>,
  ): Update {
    return {
      update_id: updateId,
      message: {
        message_id: updateId,
        date: Math.floor(Date.now() / 1000),
        chat: { id: TELEGRAM_CHAT_ID, type: 'private', first_name: 'Tester' },
        from: { id: TELEGRAM_USER_ID, is_bot: false, first_name: 'Tester', username: 'tester' },
        ...fields,
      },
    } as unknown as Update;
  }

  function makeCallbackUpdate(updateId: number, data: string): Update {
    return {
      update_id: updateId,
      callback_query: {
        id: `cb-${updateId}`,
        from: { id: TELEGRAM_USER_ID, is_bot: false, first_name: 'Tester', username: 'tester' },
        chat_instance: 'instance-1',
        data,
        message: {
          message_id: updateId - 1,
          date: Math.floor(Date.now() / 1000),
          chat: { id: TELEGRAM_CHAT_ID, type: 'private', first_name: 'Tester' },
          text: 'Draft',
        },
      },
    } as unknown as Update;
  }

  async function linkAccount(): Promise<void> {
    const pairRes = await pairCodeHandler(
      jsonRequest('http://localhost/api/telegram/pair-code', 'POST', undefined, token),
    );
    const { code } = (await pairRes.json()) as { code: string };
    await bot.handleUpdate(
      makeMessageUpdate(10, {
        text: `/start ${code}`,
        entities: [{ offset: 0, length: 6, type: 'bot_command' }],
      }),
    );
  }

  beforeEach(async () => {
    handle = await setupTestDb();
    process.env.TELEGRAM_WEBHOOK_SECRET = 'super-secret-webhook-token';
    calls = [];

    sampleJpeg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 220, g: 220, b: 220 } },
    })
      .jpeg()
      .toBuffer();

    setR2AdapterOverride({
      async createPresignedPutUrl({ key }) {
        return `https://r2.test.local/put/${key}`;
      },
      async createPresignedGetUrl(key) {
        return `https://r2.test.local/get/${key}`;
      },
      async uploadBuffer() {
        return;
      },
    });

    visionSpy = vi.fn(async () => ({
      is_receipt: true,
      purchase_date: '2026-12-23',
      merchant_or_title: 'Kopi Kenangan',
      amount: 32000,
      category_id: null,
    }));

    setLlmAdapterOverride({
      async parseReceiptText() {
        return {
          purchase_date: '2026-12-23',
          merchant_or_title: 'Store',
          amount: 10000,
          category_id: null,
        };
      },
      parseReceiptImage: visionSpy,
    });

    const reg = (await (
      await registerHandler(
        jsonRequest('http://localhost/api/auth/register', 'POST', {
          email: 'tg@example.com',
          password: 'password1234',
        }),
      )
    ).json()) as { token: string };
    token = reg.token;

    bot = createTelegramBot({
      token: '12345:test-token',
      downloadFileBuffer: async () => sampleJpeg,
    });

    bot.botInfo = {
      id: 12345,
      is_bot: true,
      first_name: 'CashJournalBot',
      username: 'CashJournalBot',
      can_join_groups: false,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: false,
    } as unknown as typeof bot.botInfo;

    bot.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload: payload as Record<string, unknown> });
      return { ok: true, result: true } as never;
    });
  });

  afterEach(async () => {
    setR2AdapterOverride(null);
    setLlmAdapterOverride(null);
    await handle.close();
  });

  it('0. Rejects webhook requests with missing or invalid secret token', async () => {
    const res = await webhookPostHandler(
      new Request('http://localhost/api/webhooks/telegram', {
        method: 'POST',
        headers: { 'x-telegram-bot-api-secret-token': 'wrong-secret' },
        body: '{}',
      }),
    );
    expect(res.status).toBe(401);
  });

  it('1. Rejects expired 6-digit pairing code', async () => {
    const pairRes = await pairCodeHandler(
      jsonRequest('http://localhost/api/telegram/pair-code', 'POST', undefined, token),
    );
    const { code } = (await pairRes.json()) as { code: string };

    // Expire code in DB
    await handle.db
      .update(telegramPairingCodes)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(telegramPairingCodes.code, code));

    await bot.handleUpdate(
      makeMessageUpdate(1, {
        text: `/start ${code}`,
        entities: [{ offset: 0, length: 6, type: 'bot_command' }],
      }),
    );

    const reply = calls.find((c) => c.method === 'sendMessage');
    expect(String(reply?.payload.text)).toContain('invalid or expired');
  });

  it('2. Rejects text-only expense message with guidance to send a photo', async () => {
    await linkAccount();
    calls = [];

    await bot.handleUpdate(makeMessageUpdate(20, { text: 'coffee 25000' }));

    const reply = calls.find((c) => c.method === 'sendMessage');
    expect(String(reply?.payload.text)).toContain('Expenses require visual proof');
  });

  it('3. Photo with caption "kopi 25000" creates draft deterministically without calling LLM', async () => {
    await linkAccount();
    calls = [];

    await bot.handleUpdate(
      makeMessageUpdate(30, {
        caption: 'kopi 25000',
        photo: [{ file_id: 'photo-1', file_unique_id: 'u1', width: 400, height: 300 }],
      }),
    );

    expect(visionSpy).not.toHaveBeenCalled();
    const reply = calls.find((c) => c.method === 'sendMessage');
    expect(String(reply?.payload.text)).toContain('Rp 25.000');
    expect(String(reply?.payload.text)).toContain('kopi');
  });

  it('4. Photo without caption invokes Vision LLM and commits cleanly on [Save Paid] and [Save Unpaid]', async () => {
    await linkAccount();
    calls = [];

    // First photo -> Save Paid
    await bot.handleUpdate(
      makeMessageUpdate(40, {
        photo: [{ file_id: 'photo-2', file_unique_id: 'u2', width: 400, height: 300 }],
      }),
    );
    expect(visionSpy).toHaveBeenCalledTimes(1);

    const paidCard = calls.find((c) => c.method === 'sendMessage');
    const paidMarkup = paidCard?.payload.reply_markup as {
      inline_keyboard: Array<Array<{ callback_data: string }>>;
    };
    const savePaidCallback = paidMarkup.inline_keyboard[0]![0]!.callback_data;
    expect(savePaidCallback.startsWith('dp:')).toBe(true);
    expect(Buffer.byteLength(savePaidCallback, 'utf8')).toBeLessThanOrEqual(64);

    await bot.handleUpdate(makeCallbackUpdate(41, savePaidCallback));

    // Second photo -> Save Unpaid
    calls = [];
    await bot.handleUpdate(
      makeMessageUpdate(42, {
        photo: [{ file_id: 'photo-3', file_unique_id: 'u3', width: 400, height: 300 }],
      }),
    );
    const unpaidCard = calls.find((c) => c.method === 'sendMessage');
    const unpaidMarkup = unpaidCard?.payload.reply_markup as {
      inline_keyboard: Array<Array<{ callback_data: string }>>;
    };
    const saveUnpaidCallback = unpaidMarkup.inline_keyboard[0]![1]!.callback_data;
    expect(saveUnpaidCallback.startsWith('du:')).toBe(true);

    await bot.handleUpdate(makeCallbackUpdate(43, saveUnpaidCallback));

    // Verify both records committed cleanly in PostgreSQL
    const ledgerRes = await transactionsGetHandler(
      jsonRequest('http://localhost/api/transactions', 'GET', undefined, token),
    );
    const ledger = (await ledgerRes.json()) as {
      transactions: Array<{ status: string; source: string; amount: number; payment_date: string | null }>;
    };

    expect(ledger.transactions).toHaveLength(2);
    const paidRow = ledger.transactions.find((t) => t.status === 'PAID');
    const unpaidRow = ledger.transactions.find((t) => t.status === 'UNPAID');
    expect(paidRow?.source).toBe('TELEGRAM');
    expect(paidRow?.amount).toBe(32000);
    expect(paidRow?.payment_date).toBe('2026-12-23');
    expect(unpaidRow?.source).toBe('TELEGRAM');
    expect(unpaidRow?.payment_date).toBeNull();
  });
});
