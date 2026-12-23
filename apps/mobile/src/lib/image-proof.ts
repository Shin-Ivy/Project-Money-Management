import { MAX_PROOF_BYTES } from '@cash-journal/shared';
import * as ImageManipulator from 'expo-image-manipulator';
import { mobileApi } from './api';

export interface PreparedProofImage {
  uri: string;
  mimeType: 'image/jpeg';
  fileSize: number;
}

/**
 * Resizes image to max-width 1280px and re-encodes as JPEG (strips EXIF metadata cleanly on iOS & Android).
 */
export async function prepareProofImage(sourceUri: string): Promise<PreparedProofImage> {
  const manipulated = await ImageManipulator.manipulateAsync(
    sourceUri,
    [{ resize: { width: 1280 } }],
    {
      compress: 0.78,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );

  const response = await fetch(manipulated.uri);
  const blob = await response.blob();
  const fileSize = blob.size;

  if (fileSize <= 0 || fileSize > MAX_PROOF_BYTES) {
    // Re-compress more aggressively if still above 1 MB
    const smaller = await ImageManipulator.manipulateAsync(
      manipulated.uri,
      [{ resize: { width: 1024 } }],
      {
        compress: 0.58,
        format: ImageManipulator.SaveFormat.JPEG,
      },
    );
    const smallBlob = await (await fetch(smaller.uri)).blob();
    if (smallBlob.size <= 0 || smallBlob.size > MAX_PROOF_BYTES) {
      throw new Error('Compressed proof photo exceeds the 1 MB upload limit.');
    }
    return { uri: smaller.uri, mimeType: 'image/jpeg', fileSize: smallBlob.size };
  }

  return { uri: manipulated.uri, mimeType: 'image/jpeg', fileSize };
}

/**
 * Requests a 5-minute presigned PUT URL and uploads the EXIF-free image directly to Cloudflare R2.
 */
export async function uploadProofToR2(
  token: string,
  prepared: PreparedProofImage,
): Promise<string> {
  const presigned = await mobileApi.presignUpload(token, {
    mime_type: prepared.mimeType,
    file_size: prepared.fileSize,
  });

  const fileRes = await fetch(prepared.uri);
  const blob = await fileRes.blob();

  const putRes = await fetch(presigned.upload_url, {
    method: 'PUT',
    headers: {
      'content-type': prepared.mimeType,
    },
    body: blob,
  });

  if (!putRes.ok) {
    throw new Error(`Direct proof upload to storage failed (HTTP ${putRes.status})`);
  }

  return presigned.proof_object_key;
}
