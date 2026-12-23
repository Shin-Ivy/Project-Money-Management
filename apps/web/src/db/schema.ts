import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telegramLinks = pgTable('telegram_links', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  telegramUserId: bigint('telegram_user_id', { mode: 'number' }).notNull().unique(),
  telegramUsername: text('telegram_username'),
  linkedAt: timestamp('linked_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telegramPairingCodes = pgTable('telegram_pairing_codes', {
  code: char('code', { length: 6 }).primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const wallets = pgTable('wallets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  initialBalance: bigint('initial_balance', { mode: 'number' }).default(0).notNull(),
  isArchived: boolean('is_archived').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').$type<'INCOME' | 'EXPENSE'>().notNull(),
  },
  (table) => [
    unique('categories_user_name_type_unique').on(table.userId, table.name, table.type),
    check('chk_category_type', sql`${table.type} IN ('INCOME', 'EXPENSE')`),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<'INCOME' | 'EXPENSE' | 'TRANSFER'>().notNull(),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id),
    toWalletId: uuid('to_wallet_id').references(() => wallets.id),
    categoryId: uuid('category_id').references(() => categories.id),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    merchantOrTitle: text('merchant_or_title').notNull(),
    notes: text('notes'),
    purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
    paymentDate: date('payment_date', { mode: 'string' }),
    status: text('status').$type<'PAID' | 'UNPAID' | 'VOID'>().notNull(),
    proofType: text('proof_type').$type<'RECEIPT' | 'ITEM' | 'CONTEXT'>(),
    proofObjectKey: text('proof_object_key'),
    source: text('source').$type<'MOBILE' | 'TELEGRAM'>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('chk_transaction_type', sql`${table.type} IN ('INCOME', 'EXPENSE', 'TRANSFER')`),
    check('chk_transaction_amount', sql`${table.amount} > 0`),
    check('chk_transaction_status', sql`${table.status} IN ('PAID', 'UNPAID', 'VOID')`),
    check(
      'chk_transaction_proof_type',
      sql`${table.proofType} IS NULL OR ${table.proofType} IN ('RECEIPT', 'ITEM', 'CONTEXT')`,
    ),
    check('chk_transaction_source', sql`${table.source} IN ('MOBILE', 'TELEGRAM')`),
    check(
      'chk_expense_proof',
      sql`${table.type} <> 'EXPENSE' OR (${table.proofType} IS NOT NULL AND ${table.proofObjectKey} IS NOT NULL)`,
    ),
    check(
      'chk_transfer_wallets',
      sql`(${table.type} = 'TRANSFER' AND ${table.toWalletId} IS NOT NULL AND ${table.toWalletId} <> ${table.walletId}) OR (${table.type} <> 'TRANSFER' AND ${table.toWalletId} IS NULL)`,
    ),
    check(
      'chk_payment_status',
      sql`(${table.status} = 'PAID' AND ${table.paymentDate} IS NOT NULL) OR (${table.status} = 'UNPAID' AND ${table.paymentDate} IS NULL) OR (${table.status} = 'VOID')`,
    ),
    index('idx_transactions_user_purchase_date').on(table.userId, table.purchaseDate),
    index('idx_transactions_user_payment_date').on(table.userId, table.paymentDate),
    index('idx_transactions_user_wallet').on(table.userId, table.walletId),
    index('idx_transactions_user_status').on(table.userId, table.status),
  ],
);

export const aiUsageDaily = pgTable(
  'ai_usage_daily',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    usageDate: date('usage_date', { mode: 'string' }).notNull(),
    scanCount: integer('scan_count').default(0).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.usageDate] })],
);

export const telegramDrafts = pgTable(
  'telegram_drafts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    telegramChatId: bigint('telegram_chat_id', { mode: 'number' }).notNull(),
    type: text('type').$type<'INCOME' | 'EXPENSE' | 'TRANSFER'>().notNull(),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id),
    toWalletId: uuid('to_wallet_id').references(() => wallets.id),
    categoryId: uuid('category_id').references(() => categories.id),
    amount: bigint('amount', { mode: 'number' }),
    merchantOrTitle: text('merchant_or_title'),
    purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
    proofType: text('proof_type').$type<'RECEIPT' | 'ITEM' | 'CONTEXT'>(),
    proofObjectKey: text('proof_object_key'),
    awaitingTextReply: boolean('awaiting_text_reply').default(false).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_telegram_drafts_chat_expires').on(table.telegramChatId, table.expiresAt),
  ],
);
