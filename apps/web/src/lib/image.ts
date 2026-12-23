import sharp from 'sharp';

const MAX_WIDTH_PX = 1280;
const TARGET_MAX_BYTES = 300 * 1024; // 300 KB
const QUALITY_STEPS = [80, 68, 56, 44] as const;

export interface SanitizedProofImage {
  buffer: Buffer;
  width: number;
  height: number;
  bytes: number;
  mimeType: 'image/webp';
}

/**
 * Strips all EXIF/GPS/IPTC metadata, normalizes orientation, resizes to max-width 1280px,
 * and compresses to WebP while aiming to stay below 300 KB.
 */
export async function sanitizeProofImageToWebp(input: Buffer): Promise<SanitizedProofImage> {
  let bestBuffer: Buffer | null = null;
  let width = 0;
  let height = 0;

  for (const quality of QUALITY_STEPS) {
    // Omitting .withMetadata() strips EXIF/GPS metadata by default in sharp
    const result = await sharp(input)
      .rotate()
      .resize({ width: MAX_WIDTH_PX, withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    bestBuffer = result.data;
    width = result.info.width;
    height = result.info.height;

    if (result.data.byteLength <= TARGET_MAX_BYTES) {
      break;
    }
  }

  if (!bestBuffer) {
    throw new Error('Image sanitization failed');
  }

  return {
    buffer: bestBuffer,
    width,
    height,
    bytes: bestBuffer.byteLength,
    mimeType: 'image/webp',
  };
}
