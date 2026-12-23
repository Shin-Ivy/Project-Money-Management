import { registerSchema } from '@cash-journal/shared';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import {
  buildSessionCookieHeader,
  hashPassword,
  signSessionToken,
} from '@/lib/auth';
import {
  isPgErrorCode,
  jsonCreated,
  jsonError,
  jsonZodError,
  parseJsonBody,
} from '@/lib/http';
import { seedDefaultUserResources } from '@/lib/ledger';

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const { email, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  const db = getDb();

  try {
    const createdUser = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .returning({
          id: users.id,
          email: users.email,
          createdAt: users.createdAt,
        });

      if (!user) {
        throw new Error('Failed to insert user record');
      }

      await seedDefaultUserResources(tx as unknown as typeof db, user.id);
      return user;
    });

    const token = await signSessionToken({
      userId: createdUser.id,
      email: createdUser.email,
    });

    return jsonCreated(
      {
        user: {
          id: createdUser.id,
          email: createdUser.email,
          created_at: createdUser.createdAt.toISOString(),
        },
        token,
      },
      {
        headers: {
          'Set-Cookie': buildSessionCookieHeader(token),
        },
      },
    );
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      return jsonError('An account with this email already exists', 409);
    }
    throw error;
  }
}
