import { z } from 'zod';
import { isValidIsoDate } from './date';
import {
  ALLOWED_PROOF_MIMES,
  CATEGORY_TYPES,
  MAX_PROOF_BYTES,
  PROOF_TYPES,
  TRANSACTION_SOURCES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from './types';

export const isoDateSchema = z
  .string()
  .refine(isValidIsoDate, { message: 'Date must be a valid YYYY-MM-DD calendar date' });

export const positiveAmountSchema = z
  .number()
  .int('Amount must be a whole integer')
  .positive('Amount must be greater than zero')
  .max(Number.MAX_SAFE_INTEGER, 'Amount exceeds safe integer range');

export const proofObjectKeySchema = z
  .string()
  .regex(/^proofs\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/, 'Invalid proof object key format');

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

export const createWalletSchema = z.object({
  name: z.string().trim().min(1, 'Wallet name is required').max(60),
  initial_balance: z
    .number()
    .int('Initial balance must be a whole integer')
    .min(0, 'Initial balance cannot be negative')
    .max(Number.MAX_SAFE_INTEGER)
    .default(0),
});

export const updateWalletSchema = z
  .object({
    name: z.string().trim().min(1, 'Wallet name is required').max(60).optional(),
    is_archived: z.boolean().optional(),
  })
  .refine((data) => data.name !== undefined || data.is_archived !== undefined, {
    message: 'At least one field (name or is_archived) is required',
  });

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  type: z.enum(CATEGORY_TYPES),
});

export const createTransactionSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    wallet_id: z.string().uuid('Valid wallet_id is required'),
    to_wallet_id: z.string().uuid('Valid to_wallet_id is required').nullable().optional(),
    category_id: z.string().uuid('Valid category_id is required').nullable().optional(),
    amount: positiveAmountSchema,
    merchant_or_title: z.string().trim().min(1, 'Merchant or title is required').max(160),
    notes: z.string().trim().max(500).nullable().optional(),
    purchase_date: isoDateSchema,
    payment_date: isoDateSchema.nullable().optional(),
    status: z.enum(['PAID', 'UNPAID'] as const).default('PAID'),
    proof_type: z.enum(PROOF_TYPES).nullable().optional(),
    proof_object_key: proofObjectKeySchema.nullable().optional(),
    source: z.enum(TRANSACTION_SOURCES).default('MOBILE'),
  })
  .superRefine((data, ctx) => {
    // Invariant 1: Mandatory Expense Proof
    if (data.type === 'EXPENSE') {
      if (!data.proof_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['proof_type'],
          message: 'Expense transactions require a proof_type (RECEIPT, ITEM, or CONTEXT)',
        });
      }
      if (!data.proof_object_key) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['proof_object_key'],
          message: 'Expense transactions require a proof_object_key',
        });
      }
    }

    // Invariant 2: Transfer Wallets
    if (data.type === 'TRANSFER') {
      if (!data.to_wallet_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to_wallet_id'],
          message: 'Transfer transactions require a destination wallet (to_wallet_id)',
        });
      } else if (data.to_wallet_id === data.wallet_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to_wallet_id'],
          message: 'Transfer destination wallet must differ from source wallet',
        });
      }
      if (data.category_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['category_id'],
          message: 'Transfer transactions cannot have a category',
        });
      }
    } else if (data.to_wallet_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to_wallet_id'],
        message: 'Only TRANSFER transactions may specify to_wallet_id',
      });
    }

    // Invariant 3: Separated Purchase Date vs Payment Date + UNPAID only for EXPENSE
    if (data.status === 'UNPAID') {
      if (data.type !== 'EXPENSE') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['status'],
          message: 'Only EXPENSE transactions may be recorded as UNPAID',
        });
      }
      if (data.payment_date !== null && data.payment_date !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['payment_date'],
          message: 'UNPAID transactions must have payment_date set to null',
        });
      }
    }
  });

export const payTransactionSchema = z.object({
  payment_date: isoDateSchema,
});

export const presignUploadSchema = z.object({
  mime_type: z.enum(ALLOWED_PROOF_MIMES),
  file_size: z
    .number()
    .int()
    .positive('File cannot be empty')
    .max(MAX_PROOF_BYTES, 'Proof image exceeds 1 MB limit'),
});

export const parseReceiptTextSchema = z.object({
  raw_text: z
    .string()
    .trim()
    .min(15, 'Receipt OCR text must contain at least 15 characters')
    .max(12000)
    .refine((v) => /\d/.test(v), {
      message: 'Receipt OCR text must contain at least one numeric digit',
    }),
});

export const receiptDraftSchema = z.object({
  purchase_date: isoDateSchema,
  merchant_or_title: z.string().trim().min(1).max(160),
  amount: positiveAmountSchema.nullable(),
  category_id: z.string().uuid().nullable(),
  is_receipt: z.boolean().optional(),
});

export const ledgerSortFields = [
  'purchase_date',
  'payment_date',
  'status',
  'type',
  'wallet',
  'category',
  'merchant_or_title',
  'amount',
] as const;
export type LedgerSortField = (typeof ledgerSortFields)[number];

export const transactionQuerySchema = z.object({
  date_field: z.enum(['purchase_date', 'payment_date']).default('purchase_date'),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  wallet_id: z.string().uuid().optional(),
  category_id: z.string().uuid().optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  sort_by: z.enum(ledgerSortFields).default('purchase_date'),
  sort_dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
