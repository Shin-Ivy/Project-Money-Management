import { describe, expect, it } from 'vitest';
import { isEligibleReceiptOcrText } from './ocr-gate';

describe('Mobile on-device ML Kit OCR AI gate', () => {
  it('skips AI call when extracted text is shorter than 15 characters', () => {
    expect(isEligibleReceiptOcrText('Total 15000')).toBe(false);
    expect(isEligibleReceiptOcrText('')).toBe(false);
  });

  it('skips AI call when extracted text has no numeric digits', () => {
    expect(isEligibleReceiptOcrText('THANK YOU FOR VISITING OUR COFFEE SHOP')).toBe(false);
  });

  it('allows AI call when extracted text has >= 15 characters and at least one digit', () => {
    expect(isEligibleReceiptOcrText('INDOMARET SUDIRMAN TOTAL RP 47.500')).toBe(true);
  });
});
