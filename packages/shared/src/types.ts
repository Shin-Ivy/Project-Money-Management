export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_STATUSES = ['PAID', 'UNPAID', 'VOID'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const PROOF_TYPES = ['RECEIPT', 'ITEM', 'CONTEXT'] as const;
export type ProofType = (typeof PROOF_TYPES)[number];

export const TRANSACTION_SOURCES = ['MOBILE', 'TELEGRAM'] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

export const CATEGORY_TYPES = ['INCOME', 'EXPENSE'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export const ALLOWED_PROOF_MIMES = ['image/webp', 'image/jpeg'] as const;
export type AllowedProofMime = (typeof ALLOWED_PROOF_MIMES)[number];

export const MAX_PROOF_BYTES = 1_048_576; // 1 MB
export const DAILY_AI_SCAN_LIMIT = 40;
export const DEFAULT_TIMEZONE = 'Asia/Jakarta';

export const DEFAULT_WALLET_NAME = 'Cash';
export const DEFAULT_CATEGORIES: ReadonlyArray<{ name: string; type: CategoryType }> = [
  { name: 'Food & Drink', type: 'EXPENSE' },
  { name: 'Transport', type: 'EXPENSE' },
  { name: 'Bills', type: 'EXPENSE' },
  { name: 'Shopping', type: 'EXPENSE' },
  { name: 'Salary', type: 'INCOME' },
  { name: 'Other', type: 'EXPENSE' },
  { name: 'Other', type: 'INCOME' },
];

export interface UserProfile {
  id: string;
  email: string;
  created_at: string;
}

export interface WalletWithBalance {
  id: string;
  name: string;
  initial_balance: number;
  derived_balance: number;
  is_archived: boolean;
  created_at: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  type: CategoryType;
}

export interface TransactionItem {
  id: string;
  type: TransactionType;
  wallet_id: string;
  wallet_name: string;
  to_wallet_id: string | null;
  to_wallet_name: string | null;
  category_id: string | null;
  category_name: string | null;
  amount: number;
  merchant_or_title: string;
  notes: string | null;
  purchase_date: string;
  payment_date: string | null;
  status: TransactionStatus;
  proof_type: ProofType | null;
  proof_object_key: string | null;
  source: TransactionSource;
  created_at: string;
  updated_at: string;
}

export interface LedgerKpiSummary {
  total_income_paid: number;
  total_expense_paid: number;
  total_unpaid: number;
  transaction_count: number;
}

export interface LedgerResponse {
  transactions: TransactionItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpi: LedgerKpiSummary;
  wallets: WalletWithBalance[];
}

export interface ReceiptDraft {
  purchase_date: string;
  merchant_or_title: string;
  amount: number | null;
  category_id: string | null;
  is_receipt?: boolean;
}
