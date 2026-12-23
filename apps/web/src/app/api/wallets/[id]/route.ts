import { updateWalletSchema } from '@cash-journal/shared';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { wallets } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';
import { getWalletsWithDerivedBalances } from '@/lib/ledger';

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
  const parsed = updateWalletSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const db = getDb();
  const updateData: { name?: string; isArchived?: boolean } = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.is_archived !== undefined) updateData.isArchived = parsed.data.is_archived;

  const [updated] = await db
    .update(wallets)
    .set(updateData)
    .where(and(eq(wallets.id, id), eq(wallets.userId, session.userId)))
    .returning({ id: wallets.id });

  if (!updated) {
    return jsonError('Wallet not found', 404);
  }

  const all = await getWalletsWithDerivedBalances(session.userId, { includeArchived: true });
  const wallet = all.find((w) => w.id === updated.id);
  return jsonOk({ wallet });
}
