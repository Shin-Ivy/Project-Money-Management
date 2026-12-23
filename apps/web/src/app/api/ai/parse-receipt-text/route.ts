import { parseReceiptTextSchema } from '@cash-journal/shared';
import { authenticateRequest } from '@/lib/auth';
import { consumeDailyAiScanQuota, parseReceiptTextForUser } from '@/lib/ai-parser';
import { jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';
import { listUserCategories } from '@/lib/ledger';

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const body = await parseJsonBody(request);
  const parsed = parseReceiptTextSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const quota = await consumeDailyAiScanQuota(session.userId);
  if (!quota.allowed) {
    return jsonError(
      'Daily AI receipt scan limit reached (40/day). Continue with manual entry while keeping your proof attached.',
      429,
      {
        fallback: 'MANUAL_ENTRY',
        daily_limit: quota.limit,
      },
    );
  }

  const categories = await listUserCategories(session.userId);
  const draft = await parseReceiptTextForUser({
    rawText: parsed.data.raw_text,
    categories,
  });

  return jsonOk({
    draft,
    quota: {
      used: quota.scanCount,
      limit: quota.limit,
    },
  });
}
