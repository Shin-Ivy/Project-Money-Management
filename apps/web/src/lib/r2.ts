import { randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { proofObjectKeySchema, type AllowedProofMime } from '@cash-journal/shared';

const PRESIGN_TTL_SECONDS = 300; // 5 minutes

export interface R2StorageAdapter {
  createPresignedPutUrl(params: {
    key: string;
    mimeType: AllowedProofMime;
    fileSize: number;
  }): Promise<string>;
  createPresignedGetUrl(key: string): Promise<string>;
  uploadBuffer(params: { key: string; body: Buffer; contentType: AllowedProofMime }): Promise<void>;
}

let s3ClientInstance: S3Client | null = null;
let r2Override: R2StorageAdapter | null = null;

export function setR2AdapterOverride(adapter: R2StorageAdapter | null): void {
  r2Override = adapter;
}

function getBucketName(): string {
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) {
    throw new Error('R2_BUCKET_NAME environment variable is required');
  }
  return bucket;
}

function getS3Client(): S3Client {
  if (!s3ClientInstance) {
    const customEndpoint = process.env.R2_ENDPOINT?.trim();
    const customRegion = process.env.R2_REGION?.trim();
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    if ((!customEndpoint && !accountId) || !accessKeyId || !secretAccessKey) {
      throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY are required');
    }
    s3ClientInstance = new S3Client({
      region: customRegion || (customEndpoint ? 'us-east-1' : 'auto'),
      endpoint: customEndpoint || `https://${accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: Boolean(customEndpoint),
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return s3ClientInstance;
}

const defaultAdapter: R2StorageAdapter = {
  async createPresignedPutUrl({ key, mimeType, fileSize }) {
    const command = new PutObjectCommand({
      Bucket: getBucketName(),
      Key: key,
      ContentType: mimeType,
      ContentLength: fileSize,
    });
    return getSignedUrl(getS3Client(), command, { expiresIn: PRESIGN_TTL_SECONDS });
  },

  async createPresignedGetUrl(key) {
    const command = new GetObjectCommand({
      Bucket: getBucketName(),
      Key: key,
    });
    return getSignedUrl(getS3Client(), command, { expiresIn: PRESIGN_TTL_SECONDS });
  },

  async uploadBuffer({ key, body, contentType }) {
    const command = new PutObjectCommand({
      Bucket: getBucketName(),
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentLength: body.byteLength,
    });
    await getS3Client().send(command);
  },
};

function getAdapter(): R2StorageAdapter {
  return r2Override ?? defaultAdapter;
}

export function buildProofObjectKey(userId: string, mimeType: AllowedProofMime): string {
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return `proofs/${userId}/${randomUUID()}.${ext}`;
}

export function isOwnedProofKey(userId: string, objectKey: string): boolean {
  if (!proofObjectKeySchema.safeParse(objectKey).success) {
    return false;
  }
  return objectKey.startsWith(`proofs/${userId}/`);
}

export async function createPresignedPutUrl(params: {
  key: string;
  mimeType: AllowedProofMime;
  fileSize: number;
}): Promise<{ upload_url: string; expires_in_seconds: number }> {
  const upload_url = await getAdapter().createPresignedPutUrl(params);
  return { upload_url, expires_in_seconds: PRESIGN_TTL_SECONDS };
}

export async function createPresignedGetUrl(
  key: string,
): Promise<{ view_url: string; expires_in_seconds: number }> {
  const view_url = await getAdapter().createPresignedGetUrl(key);
  return { view_url, expires_in_seconds: PRESIGN_TTL_SECONDS };
}

export async function uploadProofBufferToR2(params: {
  key: string;
  body: Buffer;
  contentType: AllowedProofMime;
}): Promise<void> {
  await getAdapter().uploadBuffer(params);
}