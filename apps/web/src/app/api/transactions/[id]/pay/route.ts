import { payTransactionSchema } from '@cash-journal/shared';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { transactions } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';
import { findTransactionById } from '@/lib/ledger';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const { id } = await context.params;
  const body = await parseJsonBody(request);
  const parsed = payTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const existing = await findTransactionById(session.userId, id);
  if (!existing) {
    return jsonError('Transaction not found', 404);
  }

  if (existing.status !== 'UNPAID') {
    return jsonError(`Cannot settle transaction with status ${existing.status}`, 400);
  }

  const db = getDb();
  const [updated] = await db
    .update(transactions)
    .set({
      status: 'PAID',
      paymentDate: parsed.data.payment_date,
      updatedAt: new Date(),
    })
    .where(and(eq(transactions.id, id), eq(transactions.userId, session.userId)))
    .returning();

  if (!updated) {
    return jsonError('Failed to settle transaction', 500);
  }

  return jsonOk({
    transaction: {
      id: updated.id,
      status: updated.status,
      payment_date: updated.paymentDate,
      updated_at: updated.updatedAt.toISOString(),
    },
  });
}
