import { createWalletSchema } from '@cash-journal/shared';
import { getDb } from '@/db';
import { wallets } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import { jsonCreated, jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';
import { getWalletsWithDerivedBalances } from '@/lib/ledger';

export async function GET(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const url = new URL(request.url);
  const includeArchived = url.searchParams.get('include_archived') === 'true';
  const list = await getWalletsWithDerivedBalances(session.userId, { includeArchived });

  return jsonOk({ wallets: list });
}

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const body = await parseJsonBody(request);
  const parsed = createWalletSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const db = getDb();
  const [created] = await db
    .insert(wallets)
    .values({
      userId: session.userId,
      name: parsed.data.name,
      initialBalance: parsed.data.initial_balance,
      isArchived: false,
    })
    .returning();

  if (!created) {
    return jsonError('Failed to create wallet', 500);
  }

  return jsonCreated({
    wallet: {
      id: created.id,
      name: created.name,
      initial_balance: created.initialBalance,
      derived_balance: created.initialBalance,
      is_archived: created.isArchived,
      created_at: created.createdAt.toISOString(),
    },
  });
}
