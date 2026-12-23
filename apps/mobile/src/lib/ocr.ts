import TextRecognition from '@react-native-ml-kit/text-recognition';
import { isEligibleReceiptOcrText } from './ocr-gate';

export { isEligibleReceiptOcrText };

export interface OnDeviceOcrResult {
  rawText: string;
  eligibleForAi: boolean;
}

/**
 * Runs 100% on-device Google ML Kit Text Recognition (zero server OCR cost).
 */
export async function extractReceiptTextOnDevice(imageUri: string): Promise<OnDeviceOcrResult> {
  try {
    const result = await TextRecognition.recognize(imageUri);
    const rawText = (result?.text ?? '').trim();
    return {
      rawText,
      eligibleForAi: isEligibleReceiptOcrText(rawText),
    };
  } catch {
    return {
      rawText: '',
      eligibleForAi: false,
    };
  }
}
