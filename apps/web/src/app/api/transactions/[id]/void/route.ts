import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { transactions } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk } from '@/lib/http';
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
  const existing = await findTransactionById(session.userId, id);
  if (!existing) {
    return jsonError('Transaction not found', 404);
  }

  if (existing.status === 'VOID') {
    return jsonError('Transaction is already voided', 400);
  }

  const db = getDb();
  const [updated] = await db
    .update(transactions)
    .set({
      status: 'VOID',
      updatedAt: new Date(),
    })
    .where(and(eq(transactions.id, id), eq(transactions.userId, session.userId)))
    .returning();

  if (!updated) {
    return jsonError('Failed to void transaction', 500);
  }

  return jsonOk({
    transaction: {
      id: updated.id,
      status: updated.status,
      updated_at: updated.updatedAt.toISOString(),
    },
  });
}
