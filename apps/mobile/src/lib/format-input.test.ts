import type { TransactionItem, WalletWithBalance } from '@cash-journal/shared';
import { describe, expect, it } from 'vitest';
import {
  computeTransferPreview,
  formatCountdownMmSs,
  formatDigitsAsIdr,
  groupTransactionsByWibDate,
  sanitizeIdrDigits,
} from './format-input';

function makeTx(id: string, purchaseDate: string): TransactionItem {
  return {
    id,
    type: 'EXPENSE',
    wallet_id: 'w1',
    wallet_name: 'Cash',
    to_wallet_id: null,
    to_wallet_name: null,
    category_id: null,
    category_name: 'Food & Drink',
    amount: 25000,
    merchant_or_title: 'Coffee',
    notes: null,
    purchase_date: purchaseDate,
    payment_date: purchaseDate,
    status: 'PAID',
    proof_type: 'RECEIPT',
    proof_object_key: 'proofs/u1/p1.webp',
    source: 'MOBILE',
    created_at: `${purchaseDate}T04:00:00.000Z`,
    updated_at: `${purchaseDate}T04:00:00.000Z`,
  };
}

describe('mobile input & date-grouping helpers', () => {
  it('sanitizes and formats IDR digit strings with dot thousands separators', () => {
    expect(sanitizeIdrDigits('Rp 0025.000')).toBe('25000');
    expect(formatDigitsAsIdr('25000')).toBe('25.000');
    expect(formatDigitsAsIdr('14250000')).toBe('14.250.000');
    expect(formatDigitsAsIdr('000')).toBe('');
  });

  it('groups transactions into Today, Yesterday, and calendar date buckets using WIB', () => {
    // 2026-12-24T13:00:00Z = 2026-12-24 20:00 WIB
    const fixedNow = new Date('2026-12-24T13:00:00Z');
    const groups = groupTransactionsByWibDate(
      [
        makeTx('1', '2026-12-24'),
        makeTx('2', '2026-12-24'),
        makeTx('3', '2026-12-23'),
        makeTx('4', '2026-12-20'),
      ],
      fixedNow,
    );

    expect(groups).toHaveLength(3);
    expect(groups[0]?.label).toBe('Today, 24 Dec 2026');
    expect(groups[0]?.items).toHaveLength(2);
    expect(groups[1]?.label).toBe('Yesterday, 23 Dec 2026');
    expect(groups[2]?.label).toBe('20 Dec 2026');
  });

  it('computes accurate post-transfer balance preview and overdraft flag', () => {
    const cash: WalletWithBalance = {
      id: 'w1',
      name: 'Cash',
      initial_balance: 0,
      derived_balance: 200_000,
      is_archived: false,
      created_at: '2026-12-01T00:00:00Z',
    };
    const bank: WalletWithBalance = {
      id: 'w2',
      name: 'BCA',
      initial_balance: 0,
      derived_balance: 1_000_000,
      is_archived: false,
      created_at: '2026-12-01T00:00:00Z',
    };

    const ok = computeTransferPreview(cash, bank, 150_000);
    expect(ok).toEqual({ fromAfter: 50_000, toAfter: 1_150_000, wouldOverdraft: false });

    const overdraft = computeTransferPreview(cash, bank, 300_000);
    expect(overdraft).toEqual({ fromAfter: -100_000, toAfter: 1_300_000, wouldOverdraft: true });

    expect(computeTransferPreview(cash, cash, 50_000)).toBeNull();
  });

  it('formats Telegram pairing countdown cleanly in MM:SS', () => {
    expect(formatCountdownMmSs(299_000)).toBe('04:59');
    expect(formatCountdownMmSs(5_000)).toBe('00:05');
    expect(formatCountdownMmSs(-1000)).toBe('00:00');
  });
});
