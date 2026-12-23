import { createCategorySchema } from '@cash-journal/shared';
import { getDb } from '@/db';
import { categories } from '@/db/schema';
import { authenticateRequest } from '@/lib/auth';
import {
  isPgErrorCode,
  jsonCreated,
  jsonError,
  jsonOk,
  jsonZodError,
  parseJsonBody,
} from '@/lib/http';
import { listUserCategories } from '@/lib/ledger';

export async function GET(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const list = await listUserCategories(session.userId);
  return jsonOk({ categories: list });
}

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const body = await parseJsonBody(request);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const db = getDb();
  try {
    const [created] = await db
      .insert(categories)
      .values({
        userId: session.userId,
        name: parsed.data.name,
        type: parsed.data.type,
      })
      .returning({
        id: categories.id,
        name: categories.name,
        type: categories.type,
      });

    if (!created) {
      return jsonError('Failed to create category', 500);
    }

    return jsonCreated({ category: created });
  } catch (error) {
    if (isPgErrorCode(error, '23505')) {
      return jsonError('A category with this name and type already exists', 409);
    }
    throw error;
  }
}
