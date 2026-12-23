import { createTransactionSchema, transactionQuerySchema } from '@cash-journal/shared';
import { getDb } from '@/db';
import { transactions } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  jsonZodError,
  parseJsonBody,
} from '@/lib/http';
import {
  assertCategoryOwnership,
  assertWalletOwnership,
  queryLedger,
} from '@/lib/ledger';

export async function GET(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const url = new URL(request.url);
  const rawParams: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    if (value !== '') {
      rawParams[key] = value;
    }
  });

  const parsed = transactionQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const ledger = await queryLedger(session.userId, parsed.data);
  return jsonOk(ledger);
}

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const body = await parseJsonBody(request);
  const parsed = createTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const data = parsed.data;

  // Enforce proof object key ownership prefix
  if (data.proof_object_key && !data.proof_object_key.startsWith(`proofs/${session.userId}/`)) {
    return jsonError('Proof object key does not belong to authenticated user', 403);
  }

  // Enforce wallet ownership
  const ownsSource = await assertWalletOwnership(session.userId, data.wallet_id);
  if (!ownsSource) {
    return jsonError('Source wallet not found', 404);
  }

  if (data.to_wallet_id) {
    const ownsDest = await assertWalletOwnership(session.userId, data.to_wallet_id);
    if (!ownsDest) {
      return jsonError('Destination wallet not found', 404);
    }
  }

  // Enforce category ownership and matching type
  if (data.category_id && (data.type === 'INCOME' || data.type === 'EXPENSE')) {
    const ownsCat = await assertCategoryOwnership(session.userId, data.category_id, data.type);
    if (!ownsCat) {
      return jsonError('Category not found for this transaction type', 404);
    }
  }

  const resolvedPaymentDate =
    data.status === 'PAID' ? (data.payment_date ?? data.purchase_date) : null;

  const db = getDb();
  const [created] = await db
    .insert(transactions)
    .values({
      userId: session.userId,
      type: data.type,
      walletId: data.wallet_id,
      toWalletId: data.to_wallet_id ?? null,
      categoryId: data.category_id ?? null,
      amount: data.amount,
      merchantOrTitle: data.merchant_or_title,
      notes: data.notes ?? null,
      purchaseDate: data.purchase_date,
      paymentDate: resolvedPaymentDate,
      status: data.status,
      proofType: data.proof_type ?? null,
      proofObjectKey: data.proof_object_key ?? null,
      source: data.source,
    })
    .returning();

  if (!created) {
    return jsonError('Failed to create transaction', 500);
  }

  return jsonCreated({
    transaction: {
      id: created.id,
      type: created.type,
      wallet_id: created.walletId,
      to_wallet_id: created.toWalletId,
      category_id: created.categoryId,
      amount: created.amount,
      merchant_or_title: created.merchantOrTitle,
      notes: created.notes,
      purchase_date: created.purchaseDate,
      payment_date: created.paymentDate,
      status: created.status,
      proof_type: created.proofType,
      proof_object_key: created.proofObjectKey,
      source: created.source,
      created_at: created.createdAt.toISOString(),
      updated_at: created.updatedAt.toISOString(),
    },
  });
}
