import {
  formatCalendarDate,
  getTodayWibIsoDate,
  type TransactionItem,
  type WalletWithBalance,
} from '@cash-journal/shared';

/**
 * Strips non-digit characters and leading zeros for clean integer IDR input state.
 */
export function sanitizeIdrDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '').replace(/^0+/, '');
  return digits.slice(0, 15);
}

/**
 * Formats raw digit string into dot-grouped IDR display without prefix (e.g. "25000" -> "25.000").
 */
export function formatDigitsAsIdr(digits: string): string {
  const clean = sanitizeIdrDigits(digits);
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function getPreviousIsoDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const utc = new Date(Date.UTC(year, month, day - 1));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface TransactionDateGroup {
  isoDate: string;
  label: string;
  items: TransactionItem[];
}

/**
 * Groups transactions by purchase_date with calm labels ("Today", "Yesterday", or "DD Mon YYYY")
 * anchored strictly in Asia/Jakarta (WIB / UTC+7) to prevent timezone drift.
 */
export function groupTransactionsByWibDate(
  transactions: TransactionItem[],
  now: Date = new Date(),
): TransactionDateGroup[] {
  const todayIso = getTodayWibIsoDate(now);
  const yesterdayIso = getPreviousIsoDate(todayIso);
  const byDate = new Map<string, TransactionItem[]>();

  for (const tx of transactions) {
    const existing = byDate.get(tx.purchase_date);
    if (existing) {
      existing.push(tx);
    } else {
      byDate.set(tx.purchase_date, [tx]);
    }
  }

  return Array.from(byDate.entries()).map(([isoDate, items]) => {
    let label = formatCalendarDate(isoDate);
    if (isoDate === todayIso) {
      label = `Today, ${formatCalendarDate(isoDate)}`;
    } else if (isoDate === yesterdayIso) {
      label = `Yesterday, ${formatCalendarDate(isoDate)}`;
    }
    return { isoDate, label, items };
  });
}

export interface TransferBalancePreview {
  fromAfter: number;
  toAfter: number;
  wouldOverdraft: boolean;
}

/**
 * Pure preview of post-transfer derived balances for both wallets before committing.
 */
export function computeTransferPreview(
  fromWallet: WalletWithBalance | undefined,
  toWallet: WalletWithBalance | undefined,
  amount: number | null,
): TransferBalancePreview | null {
  if (!fromWallet || !toWallet || !amount || amount <= 0 || fromWallet.id === toWallet.id) {
    return null;
  }
  const fromAfter = fromWallet.derived_balance - amount;
  const toAfter = toWallet.derived_balance + amount;
  return {
    fromAfter,
    toAfter,
    wouldOverdraft: fromAfter < 0,
  };
}

/**
 * Formats remaining countdown milliseconds as MM:SS (e.g., "04:32").
 */
export function formatCountdownMmSs(remainingMs: number): string {
  const clampedSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(clampedSec / 60);
  const secs = clampedSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
