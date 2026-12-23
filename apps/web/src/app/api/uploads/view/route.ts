import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk } from '@/lib/http';
import { createPresignedGetUrl, isOwnedProofKey } from '@/lib/r2';

export async function GET(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const url = new URL(request.url);
  const key = url.searchParams.get('key')?.trim() ?? '';
  if (!key) {
    return jsonError('Missing proof object key query parameter', 400);
  }

  if (!isOwnedProofKey(session.userId, key)) {
    return jsonError('Access denied: proof object does not belong to authenticated user', 403);
  }

  const signed = await createPresignedGetUrl(key);
  return jsonOk({
    proof_object_key: key,
    view_url: signed.view_url,
    expires_in_seconds: signed.expires_in_seconds,
  });
}
