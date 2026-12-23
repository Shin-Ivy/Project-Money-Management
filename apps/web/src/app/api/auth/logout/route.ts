import { buildClearSessionCookieHeader } from '@/lib/auth';
import { jsonOk } from '@/lib/http';

export async function POST() {
  return jsonOk(
    { ok: true },
    {
      headers: {
        'Set-Cookie': buildClearSessionCookieHeader(),
      },
    },
  );
}
