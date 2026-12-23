import { presignUploadSchema } from '@cash-journal/shared';
import { authenticateRequest } from '@/lib/auth';
import { jsonError, jsonOk, jsonZodError, parseJsonBody } from '@/lib/http';
import { buildProofObjectKey, createPresignedPutUrl } from '@/lib/r2';

export async function POST(request: Request) {
  const session = await authenticateRequest(request);
  if (!session) {
    return jsonError('Unauthorized', 401);
  }

  const body = await parseJsonBody(request);
  const parsed = presignUploadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonZodError(parsed.error);
  }

  const key = buildProofObjectKey(session.userId, parsed.data.mime_type);
  const signed = await createPresignedPutUrl({
    key,
    mimeType: parsed.data.mime_type,
    fileSize: parsed.data.file_size,
  });

  return jsonOk({
    proof_object_key: key,
    upload_url: signed.upload_url,
    expires_in_seconds: signed.expires_in_seconds,
  });
}
