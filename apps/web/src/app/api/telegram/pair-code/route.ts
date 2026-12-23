import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { telegramPairingCodes } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk } from '@/lib/http';

const PAIRING_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx
      .delete(telegramPairingCodes)
      .where(eq(telegramPairingCodes.userId, session.userId));

    await tx.insert(telegramPairingCodes).values({
      code,
      userId: session.userId,
      expiresAt,
    });
  });

  const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'CashJournalBot';

  return jsonOk({
    code,
    expires_at: expiresAt.toISOString(),
    deep_link: `https://t.me/${botUsername}?start=${code}`,
  });
}
