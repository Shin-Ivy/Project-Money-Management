import {
  DEFAULT_CATEGORIES,
  DEFAULT_WALLET_NAME,
  type CategoryItem,
  type LedgerKpiSummary,
  type LedgerResponse,
  type TransactionItem,
  type WalletWithBalance,
} from '@cash-journal/shared';
import type { z } from 'zod';
import { and, asc, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db';
import { categories, transactions, wallets } from '@/db/schema';
import type { transactionQuerySchema } from '@cash-journal/shared';

export type LedgerQueryInput = z.infer<typeof transactionQuerySchema>;

export async function seedDefaultUserResources(db: AppDatabase, userId: string): Promise<void> {
  await db.insert(wallets).values({
    userId,
    name: DEFAULT_WALLET_NAME,
    initialBalance: 0,
    isArchived: false,
  });

  await db.insert(categories).values(
    DEFAULT_CATEGORIES.map((cat) => ({
      userId,
      name: cat.name,
      type: cat.type,
    })),
  );
}

/**
 * Computes ledger-derived wallet balances strictly from initial_balance + PAID transactions.
 * UNPAID and VOID transactions never mutate derived wallet balances.
 */
export async function getWalletsWithDerivedBalances(
  userId: string,
  options: { includeArchived?: boolean } = {},
): Promise<WalletWithBalance[]> {
  const db = getDb();
  const walletConditions: SQL[] = [eq(wallets.userId, userId)];
  if (!options.includeArchived) {
    walletConditions.push(eq(wallets.isArchived, false));
  }

  const walletRows = await db
    .select()
    .from(wallets)
    .where(and(...walletConditions))
    .orderBy(asc(wallets.createdAt));

  if (walletRows.length === 0) return [];

  const paidRows = await db
    .select({
      type: transactions.type,
      walletId: transactions.walletId,
      toWalletId: transactions.toWalletId,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.status, 'PAID')));

  const deltaByWallet = new Map<string, bigint>();
  const addDelta = (walletId: string, delta: bigint) => {
    deltaByWallet.set(walletId, (deltaByWallet.get(walletId) ?? 0n) + delta);
  };

  for (const row of paidRows) {
    const amount = BigInt(row.amount);
    if (row.type === 'INCOME') {
      addDelta(row.walletId, amount);
    } else if (row.type === 'EXPENSE') {
      addDelta(row.walletId, -amount);
    } else if (row.type === 'TRANSFER') {
      addDelta(row.walletId, -amount);
      if (row.toWalletId) {
        addDelta(row.toWalletId, amount);
      }
    }
  }

  return walletRows.map((wallet) => {
    const initial = BigInt(wallet.initialBalance);
    const derived = initial + (deltaByWallet.get(wallet.id) ?? 0n);
    return {
      id: wallet.id,
      name: wallet.name,
      initial_balance: wallet.initialBalance,
      derived_balance: Number(derived),
      is_archived: wallet.isArchived,
      created_at: wallet.createdAt.toISOString(),
    };
  });
}

export async function listUserCategories(userId: string): Promise<CategoryItem[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
    })
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.type), asc(categories.name));

  return rows;
}

function buildFilterConditions(userId: string, query: LedgerQueryInput): SQL[] {
  const conditions: SQL[] = [eq(transactions.userId, userId)];
  const dateColumn =
    query.date_field === 'payment_date' ? transactions.paymentDate : transactions.purchaseDate;

  if (query.from) {
    conditions.push(gte(dateColumn, query.from));
  }
  if (query.to) {
    conditions.push(lte(dateColumn, query.to));
  }
  if (query.wallet_id) {
    const walletMatch = or(
      eq(transactions.walletId, query.wallet_id),
      eq(transactions.toWalletId, query.wallet_id),
    );
    if (walletMatch) conditions.push(walletMatch);
  }
  if (query.category_id) {
    conditions.push(eq(transactions.categoryId, query.category_id));
  }
  if (query.type) {
    conditions.push(eq(transactions.type, query.type));
  }
  if (query.status) {
    conditions.push(eq(transactions.status, query.status));
  }
  if (query.q && query.q.length > 0) {
    const pattern = `%${query.q}%`;
    const searchMatch = or(
      ilike(transactions.merchantOrTitle, pattern),
      ilike(transactions.notes, pattern),
    );
    if (searchMatch) conditions.push(searchMatch);
  }

  return conditions;
}

export async function queryLedger(
  userId: string,
  query: LedgerQueryInput,
): Promise<LedgerResponse> {
  const db = getDb();
  const conditions = buildFilterConditions(userId, query);
  const whereClause = and(...conditions);

  const [allWallets, allCategories, matchingRows] = await Promise.all([
    getWalletsWithDerivedBalances(userId, { includeArchived: true }),
    listUserCategories(userId),
    db
      .select()
      .from(transactions)
      .where(whereClause)
      .orderBy(desc(transactions.purchaseDate), desc(transactions.createdAt)),
  ]);

  const walletNameMap = new Map(allWallets.map((w) => [w.id, w.name]));
  const categoryNameMap = new Map(allCategories.map((c) => [c.id, c.name]));

  let totalIncomePaid = 0n;
  let totalExpensePaid = 0n;
  let totalUnpaid = 0n;

  const mapped: TransactionItem[] = matchingRows.map((row) => {
    const amountBig = BigInt(row.amount);
    if (row.type === 'INCOME' && row.status === 'PAID') {
      totalIncomePaid += amountBig;
    } else if (row.type === 'EXPENSE' && row.status === 'PAID') {
      totalExpensePaid += amountBig;
    } else if (row.type === 'EXPENSE' && row.status === 'UNPAID') {
      totalUnpaid += amountBig;
    }

    return {
      id: row.id,
      type: row.type,
      wallet_id: row.walletId,
      wallet_name: walletNameMap.get(row.walletId) ?? 'Unknown Wallet',
      to_wallet_id: row.toWalletId,
      to_wallet_name: row.toWalletId ? (walletNameMap.get(row.toWalletId) ?? 'Unknown Wallet') : null,
      category_id: row.categoryId,
      category_name: row.categoryId ? (categoryNameMap.get(row.categoryId) ?? null) : null,
      amount: row.amount,
      merchant_or_title: row.merchantOrTitle,
      notes: row.notes,
      purchase_date: row.purchaseDate,
      payment_date: row.paymentDate,
      status: row.status,
      proof_type: row.proofType,
      proof_object_key: row.proofObjectKey,
      source: row.source,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  });

  const dirFactor = query.sort_dir === 'asc' ? 1 : -1;
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  mapped.sort((a, b) => {
    let cmp = 0;
    switch (query.sort_by) {
      case 'purchase_date':
        cmp = a.purchase_date.localeCompare(b.purchase_date);
        break;
      case 'payment_date':
        cmp = (a.payment_date ?? '').localeCompare(b.payment_date ?? '');
        break;
      case 'status':
        cmp = collator.compare(a.status, b.status);
        break;
      case 'type':
        cmp = collator.compare(a.type, b.type);
        break;
      case 'wallet':
        cmp = collator.compare(a.wallet_name, b.wallet_name);
        break;
      case 'category':
        cmp = collator.compare(a.category_name ?? '', b.category_name ?? '');
        break;
      case 'merchant_or_title':
        cmp = collator.compare(a.merchant_or_title, b.merchant_or_title);
        break;
      case 'amount':
        cmp = a.amount - b.amount;
        break;
    }
    if (cmp !== 0) return cmp * dirFactor;
    return b.created_at.localeCompare(a.created_at);
  });

  const total = mapped.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const offset = (query.page - 1) * query.limit;
  const paginated = mapped.slice(offset, offset + query.limit);

  const kpi: LedgerKpiSummary = {
    total_income_paid: Number(totalIncomePaid),
    total_expense_paid: Number(totalExpensePaid),
    total_unpaid: Number(totalUnpaid),
    transaction_count: total,
  };

  // Expose active wallets in the balance strip; include archived if explicitly filtered
  const visibleWallets = allWallets.filter(
    (w) => !w.is_archived || w.id === query.wallet_id,
  );

  return {
    transactions: paginated,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      total_pages: totalPages,
    },
    kpi,
    wallets: visibleWallets,
  };
}

export async function assertWalletOwnership(userId: string, walletId: string): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ id: wallets.id })
    .from(wallets)
    .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
    .limit(1);
  return rows.length === 1;
}

export async function assertCategoryOwnership(
  userId: string,
  categoryId: string,
  expectedType?: 'INCOME' | 'EXPENSE',
): Promise<boolean> {
  const db = getDb();
  const conditions: SQL[] = [eq(categories.id, categoryId), eq(categories.userId, userId)];
  if (expectedType) {
    conditions.push(eq(categories.type, expectedType));
  }
  const rows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(...conditions))
    .limit(1);
  return rows.length === 1;
}

export async function findTransactionById(userId: string, id: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export { sql };
