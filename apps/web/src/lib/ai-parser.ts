import {
  DAILY_AI_SCAN_LIMIT,
  getTodayWibIsoDate,
  isValidIsoDate,
  receiptDraftSchema,
  type CategoryItem,
  type ReceiptDraft,
} from '@cash-journal/shared';
import { GoogleGenAI } from '@google/genai';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { aiUsageDaily } from '@/db/schema';

export interface LlmReceiptAdapter {
  parseReceiptText(params: {
    rawText: string;
    categories: CategoryItem[];
    todayIsoDate: string;
  }): Promise<ReceiptDraft>;
  parseReceiptImage(params: {
    imageBuffer: Buffer;
    mimeType: string;
    categories: CategoryItem[];
    todayIsoDate: string;
  }): Promise<ReceiptDraft & { is_receipt: boolean }>;
}

let llmOverride: LlmReceiptAdapter | null = null;

export function setLlmAdapterOverride(adapter: LlmReceiptAdapter | null): void {
  llmOverride = adapter;
}

/**
 * Atomically consumes 1 AI scan from the user's daily quota (max 40/day in WIB).
 * Returns { allowed: false } if the user has already reached the daily limit.
 */
export async function consumeDailyAiScanQuota(
  userId: string,
  now: Date = new Date(),
): Promise<{ allowed: boolean; scanCount: number; limit: number }> {
  const db = getDb();
  const usageDate = getTodayWibIsoDate(now);

  const inserted = await db
    .insert(aiUsageDaily)
    .values({ userId, usageDate, scanCount: 1 })
    .onConflictDoUpdate({
      target: [aiUsageDaily.userId, aiUsageDaily.usageDate],
      set: {
        scanCount: sql`${aiUsageDaily.scanCount} + 1`,
      },
      setWhere: sql`${aiUsageDaily.scanCount} < ${DAILY_AI_SCAN_LIMIT}`,
    })
    .returning({ scanCount: aiUsageDaily.scanCount });

  if (inserted.length === 0) {
    return { allowed: false, scanCount: DAILY_AI_SCAN_LIMIT, limit: DAILY_AI_SCAN_LIMIT };
  }

  return {
    allowed: true,
    scanCount: inserted[0]!.scanCount,
    limit: DAILY_AI_SCAN_LIMIT,
  };
}

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) {
    throw new Error('LLM_API_KEY environment variable is required');
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.LLM_MODEL || 'gemini-3.1-flash-lite';
}

function sanitizeDraftResult(
  rawJson: unknown,
  expenseCategories: CategoryItem[],
  todayIsoDate: string,
): ReceiptDraft & { is_receipt: boolean } {
  const obj =
    rawJson && typeof rawJson === 'object' ? (rawJson as Record<string, unknown>) : {};

  const validCategoryIds = new Set(expenseCategories.map((c) => c.id));
  const rawDate = typeof obj.purchase_date === 'string' ? obj.purchase_date.trim() : '';
  const purchase_date = isValidIsoDate(rawDate) ? rawDate : todayIsoDate;

  const rawMerchant =
    typeof obj.merchant_or_title === 'string' && obj.merchant_or_title.trim().length > 0
      ? obj.merchant_or_title.trim().slice(0, 160)
      : 'Receipt Expense';

  let amount: number | null = null;
  if (typeof obj.amount === 'number' && Number.isFinite(obj.amount) && obj.amount > 0) {
    amount = Math.round(obj.amount);
  } else if (typeof obj.amount === 'string') {
    const digits = obj.amount.replace(/[^\d]/g, '');
    if (digits.length > 0) {
      const n = Number(digits);
      if (Number.isSafeInteger(n) && n > 0) amount = n;
    }
  }

  const rawCategoryId = typeof obj.category_id === 'string' ? obj.category_id : null;
  const category_id = rawCategoryId && validCategoryIds.has(rawCategoryId) ? rawCategoryId : null;
  const is_receipt = typeof obj.is_receipt === 'boolean' ? obj.is_receipt : true;

  const validated = receiptDraftSchema.parse({
    purchase_date,
    merchant_or_title: rawMerchant,
    amount,
    category_id,
    is_receipt,
  });

  return {
    purchase_date: validated.purchase_date,
    merchant_or_title: validated.merchant_or_title,
    amount: validated.amount,
    category_id: validated.category_id,
    is_receipt: validated.is_receipt ?? true,
  };
}

function extractJsonObject(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned);
}

const defaultLlmAdapter: LlmReceiptAdapter = {
  async parseReceiptText({ rawText, categories, todayIsoDate }) {
    const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');
    const categoryMenu = expenseCategories.map((c) => `- ${c.id}: ${c.name}`).join('\n');

    const prompt = [
      'Extract receipt SUMMARY ONLY (never split individual line items).',
      'Return a single strict JSON object with keys:',
      '- purchase_date: YYYY-MM-DD (default to TODAY if absent or ambiguous)',
      '- merchant_or_title: short merchant or store name (string)',
      '- amount: final grand total paid as a positive integer in IDR smallest unit (no decimals/currency symbols), or null if unreadable',
      '- category_id: one matching UUID from the allowed list below, or null',
      '',
      `TODAY (WIB): ${todayIsoDate}`,
      'ALLOWED EXPENSE CATEGORIES:',
      categoryMenu || '(none)',
      '',
      'RAW OCR TEXT:',
      rawText,
    ].join('\n');

    const ai = getGenAiClient();
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    });

    const parsedJson = extractJsonObject(response.text ?? '{}');
    return sanitizeDraftResult(parsedJson, expenseCategories, todayIsoDate);
  },

  async parseReceiptImage({ imageBuffer, mimeType, categories, todayIsoDate }) {
    const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');
    const categoryMenu = expenseCategories.map((c) => `- ${c.id}: ${c.name}`).join('\n');

    const prompt = [
      'Inspect this expense proof photo.',
      'First decide if it is a receipt/invoice/payment slip (`is_receipt: true`) or a non-receipt item/context photo (`is_receipt: false`).',
      'If it is a receipt, extract SUMMARY ONLY (no line items).',
      'Return strict JSON with keys: is_receipt (boolean), purchase_date (YYYY-MM-DD, default TODAY), merchant_or_title (string), amount (positive integer IDR grand total or null), category_id (UUID from allowed list or null).',
      '',
      `TODAY (WIB): ${todayIsoDate}`,
      'ALLOWED EXPENSE CATEGORIES:',
      categoryMenu || '(none)',
    ].join('\n');

    const ai = getGenAiClient();
    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: [
        { text: prompt },
        {
          inlineData: {
            mimeType,
            data: imageBuffer.toString('base64'),
          },
        },
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    });

    const parsedJson = extractJsonObject(response.text ?? '{}');
    return sanitizeDraftResult(parsedJson, expenseCategories, todayIsoDate);
  },
};

export async function parseReceiptTextForUser(params: {
  rawText: string;
  categories: CategoryItem[];
  todayIsoDate?: string;
}): Promise<ReceiptDraft> {
  const adapter = llmOverride ?? defaultLlmAdapter;
  const todayIsoDate = params.todayIsoDate ?? getTodayWibIsoDate();
  const expenseCategories = params.categories.filter((c) => c.type === 'EXPENSE');
  const raw = await adapter.parseReceiptText({
    rawText: params.rawText,
    categories: expenseCategories,
    todayIsoDate,
  });
  return sanitizeDraftResult(raw, expenseCategories, todayIsoDate);
}

export async function parseReceiptImageForUser(params: {
  imageBuffer: Buffer;
  mimeType: string;
  categories: CategoryItem[];
  todayIsoDate?: string;
}): Promise<ReceiptDraft & { is_receipt: boolean }> {
  const adapter = llmOverride ?? defaultLlmAdapter;
  const todayIsoDate = params.todayIsoDate ?? getTodayWibIsoDate();
  const expenseCategories = params.categories.filter((c) => c.type === 'EXPENSE');
  const raw = await adapter.parseReceiptImage({
    imageBuffer: params.imageBuffer,
    mimeType: params.mimeType,
    categories: expenseCategories,
    todayIsoDate,
  });
  return sanitizeDraftResult(raw, expenseCategories, todayIsoDate);
}
