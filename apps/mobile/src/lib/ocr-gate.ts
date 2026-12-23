/**
 * PRD Section 6.1 OCR gate:
 * Only call /api/ai/parse-receipt-text if extracted text has >= 15 chars and >= 1 numeric digit.
 */
export function isEligibleReceiptOcrText(rawText: string): boolean {
  const trimmed = rawText.trim();
  return trimmed.length >= 15 && /\d/.test(trimmed);
}
