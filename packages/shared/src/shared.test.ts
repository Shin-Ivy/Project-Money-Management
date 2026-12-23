import { describe, expect, it } from 'vitest';
import {
  createTransactionSchema,
  formatCalendarDate,
  formatIdr,
  getTodayWibIsoDate,
  isValidIsoDate,
  parsePositiveIntegerAmount,
} from './index';

const WALLET_A = '11111111-1111-4111-8111-111111111111';
const WALLET_B = '22222222-2222-4222-8222-222222222222';
const VALID_PROOF = 'proofs/11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.webp';

describe('date utilities', () => {
  it('validates Gregorian calendar dates accurately including leap years', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-12-23')).toBe(true);
  });

  it('anchors WIB today date cleanly across UTC midnight boundary', () => {
    // 2026-12-23T18:00:00Z is 2026-12-24 01:00:00 WIB (UTC+7)
    expect(getTodayWibIsoDate(new Date('2026-12-23T18:00:00Z'))).toBe('2026-12-24');
    expect(formatCalendarDate('2026-12-24')).toBe('24 Dec 2026');
    expect(formatCalendarDate(null)).toBe('-');
  });
});

describe('currency utilities', () => {
  it('formats integer IDR amounts cleanly', () => {
    expect(formatIdr(25000)).toBe('Rp 25.000');
    expect(formatIdr(1500000, { withPrefix: false })).toBe('1.500.000');
    expect(formatIdr(50000, { showPlus: true })).toBe('+Rp 50.000');
    expect(formatIdr(-12000)).toBe('-Rp 12.000');
  });

  it('parses integer and compact k/rb amounts safely', () => {
    expect(parsePositiveIntegerAmount('Rp 25.000')).toBe(25000);
    expect(parsePositiveIntegerAmount('25k')).toBe(25000);
    expect(parsePositiveIntegerAmount('15rb')).toBe(15000);
    expect(parsePositiveIntegerAmount('0')).toBeNull();
    expect(parsePositiveIntegerAmount('-5000')).toBeNull();
  });
});

describe('transaction domain invariants', () => {
  it('rejects EXPENSE without proof_type or proof_object_key', () => {
    const res = createTransactionSchema.safeParse({
      type: 'EXPENSE',
      wallet_id: WALLET_A,
      amount: 25000,
      merchant_or_title: 'Coffee',
      purchase_date: '2026-12-23',
      payment_date: '2026-12-23',
      status: 'PAID',
    });
    expect(res.success).toBe(false);
  });

  it('accepts valid EXPENSE with proof and UNPAID without payment_date', () => {
    const res = createTransactionSchema.safeParse({
      type: 'EXPENSE',
      wallet_id: WALLET_A,
      amount: 45000,
      merchant_or_title: 'Lunch invoice',
      purchase_date: '2026-12-23',
      payment_date: null,
      status: 'UNPAID',
      proof_type: 'RECEIPT',
      proof_object_key: VALID_PROOF,
    });
    expect(res.success).toBe(true);
  });

  it('rejects UNPAID transaction with non-null payment_date', () => {
    const res = createTransactionSchema.safeParse({
      type: 'EXPENSE',
      wallet_id: WALLET_A,
      amount: 45000,
      merchant_or_title: 'Lunch',
      purchase_date: '2026-12-23',
      payment_date: '2026-12-23',
      status: 'UNPAID',
      proof_type: 'RECEIPT',
      proof_object_key: VALID_PROOF,
    });
    expect(res.success).toBe(false);
  });

  it('rejects TRANSFER with identical source and destination wallet', () => {
    const res = createTransactionSchema.safeParse({
      type: 'TRANSFER',
      wallet_id: WALLET_A,
      to_wallet_id: WALLET_A,
      amount: 100000,
      merchant_or_title: 'Self transfer',
      purchase_date: '2026-12-23',
      payment_date: '2026-12-23',
      status: 'PAID',
    });
    expect(res.success).toBe(false);
  });

  it('accepts valid TRANSFER between distinct wallets without proof', () => {
    const res = createTransactionSchema.safeParse({
      type: 'TRANSFER',
      wallet_id: WALLET_A,
      to_wallet_id: WALLET_B,
      amount: 100000,
      merchant_or_title: 'Top up bank',
      purchase_date: '2026-12-23',
      payment_date: '2026-12-23',
      status: 'PAID',
    });
    expect(res.success).toBe(true);
  });
});
