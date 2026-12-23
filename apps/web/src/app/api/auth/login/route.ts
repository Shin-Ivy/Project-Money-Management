import { loginSchema } from '@cash-journal/shared';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import {
  buildSessionCookieHeader,
  signSessionToken,
  verifyPassword,
} from '@/lib/auth';
import { jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const { email, password } = parsed.data;
  const db = getDb();

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    return jsonError('Invalid email or password', 401);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return jsonError('Invalid email or password', 401);
  }

  const token = await signSessionToken({
    userId: user.id,
    email: user.email,
  });

  return jsonOk(
    {
      user: {
        id: user.id,
        email: user.email,
        created_at: user.createdAt.toISOString(),
      },
      token,
    },
    {
      headers: {
        'Set-Cookie': buildSessionCookieHeader(token),
      },
    },
  );
}
