export interface FormatIdrOptions {
  withPrefix?: boolean;
  showPlus?: boolean;
  showMinus?: boolean;
}

/**
 * Formats an integer IDR amount using dot thousands separators (0 decimal digits).
 * Accepts safe integers or bigint; never uses floating-point math.
 */
export function formatIdr(
  amount: number | bigint,
  options: FormatIdrOptions = {},
): string {
  const { withPrefix = true, showPlus = false, showMinus = false } = options;
  const value = typeof amount === 'bigint' ? amount : BigInt(Math.trunc(amount));
  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const digits = abs.toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  let sign = '';
  if (isNegative || (showMinus && abs > 0n)) {
    sign = '-';
  } else if (showPlus && abs > 0n) {
    sign = '+';
  }

  return withPrefix ? `${sign}Rp ${grouped}` : `${sign}${grouped}`;
}

/**
 * Parses a positive integer IDR value from numeric or string user input (strips separators).
 */
export function parsePositiveIntegerAmount(input: string | number): number | null {
  if (typeof input === 'number') {
    return Number.isSafeInteger(input) && input > 0 ? input : null;
  }
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Handle compact shorthand like "25k" or "25rb"
  const compactMatch = /^(\d+)(k|rb)$/i.exec(trimmed.replace(/\s+/g, ''));
  if (compactMatch) {
    const base = Number(compactMatch[1]) * 1000;
    return Number.isSafeInteger(base) && base > 0 ? base : null;
  }

  const digitsOnly = trimmed.replace(/[RpIDR\s.,]/gi, '');
  if (!/^\d+$/.test(digitsOnly)) return null;
  const parsed = Number(digitsOnly);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}
