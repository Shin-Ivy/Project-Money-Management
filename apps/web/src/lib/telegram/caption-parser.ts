import { parsePositiveIntegerAmount, type WalletWithBalance } from '@cash-journal/shared';

export interface ParsedExpenseCaption {
  amount: number;
  merchantOrTitle: string;
  walletId: string | null;
}

export interface ParsedIncomeCommand {
  amount: number;
  title: string;
  walletId: string | null;
}

export interface ParsedTransferCommand {
  amount: number;
  fromWalletId: string;
  toWalletId: string;
}

function findWalletMatch(
  tokens: string[],
  wallets: WalletWithBalance[],
): { walletId: string; consumedIndices: Set<number> } | null {
  const activeWallets = wallets.filter((w) => !w.is_archived);
  // Check multi-word wallet names first (longest name match), then single-word tokens
  const sortedWallets = [...activeWallets].sort((a, b) => b.name.length - a.name.length);
  const lowerTokens = tokens.map((t) => t.toLowerCase());

  for (const wallet of sortedWallets) {
    const walletWords = wallet.name.toLowerCase().trim().split(/\s+/);
    for (let i = 0; i <= lowerTokens.length - walletWords.length; i++) {
      let allMatch = true;
      for (let j = 0; j < walletWords.length; j++) {
        if (lowerTokens[i + j] !== walletWords[j]) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        const consumed = new Set<number>();
        for (let j = 0; j < walletWords.length; j++) {
          consumed.add(i + j);
        }
        return { walletId: wallet.id, consumedIndices: consumed };
      }
    }
  }
  return null;
}

/**
 * Deterministically parses captions with an explicit amount (e.g. "kopi 25000 BCA" or "25k coffee").
 * Returns null if no explicit numeric amount is present so caller can fall back to Vision LLM.
 */
export function parseExpenseCaption(
  caption: string | undefined,
  wallets: WalletWithBalance[],
): ParsedExpenseCaption | null {
  const trimmed = caption?.trim();
  if (!trimmed) return null;

  const rawTokens = trimmed.split(/\s+/);
  let amount: number | null = null;
  let amountTokenIdx = -1;

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i]!;
    // Handle separated "Rp 25.000" pairs cleanly
    if (/^(rp|idr)$/i.test(token) && i + 1 < rawTokens.length) {
      const nextParsed = parsePositiveIntegerAmount(rawTokens[i + 1]!);
      if (nextParsed !== null) {
        amount = nextParsed;
        amountTokenIdx = i + 1;
        break;
      }
    }
    if (/\d/.test(token)) {
      const parsed = parsePositiveIntegerAmount(token);
      if (parsed !== null) {
        amount = parsed;
        amountTokenIdx = i;
        break;
      }
    }
  }

  if (amount === null || amountTokenIdx === -1) {
    return null;
  }

  const nonAmountTokens = rawTokens.filter((token, idx) => {
    if (idx === amountTokenIdx) return false;
    if (idx === amountTokenIdx - 1 && /^(rp|idr)$/i.test(token)) return false;
    return true;
  });

  const walletMatch = findWalletMatch(nonAmountTokens, wallets);
  const titleTokens = nonAmountTokens.filter((_, idx) => !walletMatch?.consumedIndices.has(idx));
  const merchantOrTitle = titleTokens.join(' ').trim() || 'Expense';

  return {
    amount,
    merchantOrTitle: merchantOrTitle.slice(0, 160),
    walletId: walletMatch?.walletId ?? null,
  };
}

/**
 * Parses `/income <amount> <title> [wallet]`.
 */
export function parseIncomeCommand(
  argsText: string,
  wallets: WalletWithBalance[],
): ParsedIncomeCommand | null {
  const tokens = argsText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;

  const amount = parsePositiveIntegerAmount(tokens[0]!);
  if (amount === null) return null;

  const rest = tokens.slice(1);
  const walletMatch = findWalletMatch(rest, wallets);
  const titleTokens = rest.filter((_, idx) => !walletMatch?.consumedIndices.has(idx));
  const title = titleTokens.join(' ').trim();
  if (!title) return null;

  return {
    amount,
    title: title.slice(0, 160),
    walletId: walletMatch?.walletId ?? null,
  };
}

/**
 * Parses `/transfer <amount> <from_wallet> <to_wallet>`.
 */
export function parseTransferCommand(
  argsText: string,
  wallets: WalletWithBalance[],
): ParsedTransferCommand | null {
  const tokens = argsText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 3) return null;

  const amount = parsePositiveIntegerAmount(tokens[0]!);
  if (amount === null) return null;

  const activeWallets = wallets.filter((w) => !w.is_archived);
  const rest = tokens.slice(1);
  const lowerRest = rest.map((t) => t.toLowerCase());

  // Match first wallet at start of rest, and second wallet across the remaining tokens
  for (let split = 1; split < lowerRest.length; split++) {
    const leftName = lowerRest.slice(0, split).join(' ');
    const rightName = lowerRest.slice(split).join(' ');
    const fromWallet = activeWallets.find((w) => w.name.toLowerCase() === leftName);
    const toWallet = activeWallets.find((w) => w.name.toLowerCase() === rightName);
    if (fromWallet && toWallet && fromWallet.id !== toWallet.id) {
      return {
        amount,
        fromWalletId: fromWallet.id,
        toWalletId: toWallet.id,
      };
    }
  }

  return null;
}
