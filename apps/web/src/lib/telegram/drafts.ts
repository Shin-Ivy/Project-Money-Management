import { and, desc, eq, gt } from 'drizzle-orm';
import { getDb } from '@/db';
import { telegramDrafts } from '@/db/schema';

const DRAFT_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface CreateDraftInput {
  userId: string;
  telegramChatId: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  amount?: number | null;
  merchantOrTitle?: string | null;
  purchaseDate: string;
  proofType?: 'RECEIPT' | 'ITEM' | 'CONTEXT' | null;
  proofObjectKey?: string | null;
  awaitingTextReply?: boolean;
}

export async function createTelegramDraft(input: CreateDraftInput) {
  const db = getDb();
  const expiresAt = new Date(Date.now() + DRAFT_TTL_MS);

  const [created] = await db
    .insert(telegramDrafts)
    .values({
      userId: input.userId,
      telegramChatId: input.telegramChatId,
      type: input.type,
      walletId: input.walletId,
      toWalletId: input.toWalletId ?? null,
      categoryId: input.categoryId ?? null,
      amount: input.amount ?? null,
      merchantOrTitle: input.merchantOrTitle ?? null,
      purchaseDate: input.purchaseDate,
      proofType: input.proofType ?? null,
      proofObjectKey: input.proofObjectKey ?? null,
      awaitingTextReply: input.awaitingTextReply ?? false,
      expiresAt,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create Telegram draft');
  }
  return created;
}

export async function getActiveTelegramDraft(draftId: string, userId: string) {
  const db = getDb();
  const now = new Date();
  const rows = await db
    .select()
    .from(telegramDrafts)
    .where(
      and(
        eq(telegramDrafts.id, draftId),
        eq(telegramDrafts.userId, userId),
        gt(telegramDrafts.expiresAt, now),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function getLatestAwaitingReplyDraft(userId: string, chatId: number) {
  const db = getDb();
  const now = new Date();
  const rows = await db
    .select()
    .from(telegramDrafts)
    .where(
      and(
        eq(telegramDrafts.userId, userId),
        eq(telegramDrafts.telegramChatId, chatId),
        eq(telegramDrafts.awaitingTextReply, true),
        gt(telegramDrafts.expiresAt, now),
      ),
    )
    .orderBy(desc(telegramDrafts.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateTelegramDraft(
  draftId: string,
  userId: string,
  patch: Partial<{
    walletId: string;
    amount: number | null;
    merchantOrTitle: string | null;
    awaitingTextReply: boolean;
  }>,
) {
  const db = getDb();
  const [updated] = await db
    .update(telegramDrafts)
    .set(patch)
    .where(and(eq(telegramDrafts.id, draftId), eq(telegramDrafts.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function deleteTelegramDraft(draftId: string, userId: string): Promise<void> {
  const db = getDb();
  await db
    .delete(telegramDrafts)
    .where(and(eq(telegramDrafts.id, draftId), eq(telegramDrafts.userId, userId)));
}
