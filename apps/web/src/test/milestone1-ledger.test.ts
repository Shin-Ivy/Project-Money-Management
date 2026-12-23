import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { GET as walletsGetHandler, POST as walletsPostHandler } from '@/app/api/wallets/route';
import {
  GET as transactionsGetHandler,
  POST as transactionsPostHandler,
} from '@/app/api/transactions/route';
import { PATCH as payHandler } from '@/app/api/transactions/[id]/pay/route';
import { PATCH as voidHandler } from '@/app/api/transactions/[id]/void/route';
import { setupTestDb, type TestDbHandle } from './test-db';

function jsonRequest(url: string, method: string, body?: unknown, token?: string): Request {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Milestone 1: PostgreSQL Ledger & Accounting Invariants', () => {
  let handle: TestDbHandle;
  let token: string;
  let userId: string;
  let cashWalletId: string;
  let bankWalletId: string;

  beforeEach(async () => {
    handle = await setupTestDb();

    const regRes = await registerHandler(
      jsonRequest('http://localhost/api/auth/register', 'POST', {
        email: 'ledger@example.com',
        password: 'password1234',
      }),
    );
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as { user: { id: string }; token: string };
    token = regData.token;
    userId = regData.user.id;

    const walletsRes = await walletsGetHandler(
      jsonRequest('http://localhost/api/wallets', 'GET', undefined, token),
    );
    const walletsData = (await walletsRes.json()) as {
      wallets: Array<{ id: string; name: string; derived_balance: number }>;
    };
    expect(walletsData.wallets).toHaveLength(1);
    cashWalletId = walletsData.wallets[0]!.id;

    const bankRes = await walletsPostHandler(
      jsonRequest(
        'http://localhost/api/wallets',
        'POST',
        { name: 'BCA Main', initial_balance: 1_000_000 },
        token,
      ),
    );
    expect(bankRes.status).toBe(201);
    const bankData = (await bankRes.json()) as { wallet: { id: string } };
    bankWalletId = bankData.wallet.id;
  });

  afterEach(async () => {
    await handle.close();
  });

  it('1. Rejects EXPENSE without proof_object_key or proof_type with HTTP 400', async () => {
    const res = await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'EXPENSE',
          wallet_id: bankWalletId,
          amount: 25_000,
          merchant_or_title: 'Coffee shop',
          purchase_date: '2026-12-23',
          payment_date: '2026-12-23',
          status: 'PAID',
        },
        token,
      ),
    );
    expect(res.status).toBe(400);
  });

  it('2. Leaves derived wallet balance unchanged for UNPAID expense until /pay is called', async () => {
    const proofKey = `proofs/${userId}/${randomUUID()}.webp`;
    const createRes = await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'EXPENSE',
          wallet_id: bankWalletId,
          amount: 150_000,
          merchant_or_title: 'Electricity bill',
          purchase_date: '2026-12-20',
          payment_date: null,
          status: 'UNPAID',
          proof_type: 'RECEIPT',
          proof_object_key: proofKey,
        },
        token,
      ),
    );
    expect(createRes.status).toBe(201);
    const { transaction } = (await createRes.json()) as { transaction: { id: string } };

    // Balance must still be 1_000_000 while UNPAID
    const beforeWallets = (await (
      await walletsGetHandler(jsonRequest('http://localhost/api/wallets', 'GET', undefined, token))
    ).json()) as { wallets: Array<{ id: string; derived_balance: number }> };
    expect(beforeWallets.wallets.find((w) => w.id === bankWalletId)?.derived_balance).toBe(
      1_000_000,
    );

    // Ledger KPI shows 150_000 unpaid and 0 paid expense
    const beforeLedger = (await (
      await transactionsGetHandler(
        jsonRequest('http://localhost/api/transactions', 'GET', undefined, token),
      )
    ).json()) as { kpi: { total_unpaid: number; total_expense_paid: number } };
    expect(beforeLedger.kpi.total_unpaid).toBe(150_000);
    expect(beforeLedger.kpi.total_expense_paid).toBe(0);

    // Mark as PAID
    const payRes = await payHandler(
      jsonRequest(
        `http://localhost/api/transactions/${transaction.id}/pay`,
        'PATCH',
        { payment_date: '2026-12-23' },
        token,
      ),
      { params: Promise.resolve({ id: transaction.id }) },
    );
    expect(payRes.status).toBe(200);

    // Balance now deducts 150_000 -> 850_000
    const afterWallets = (await (
      await walletsGetHandler(jsonRequest('http://localhost/api/wallets', 'GET', undefined, token))
    ).json()) as { wallets: Array<{ id: string; derived_balance: number }> };
    expect(afterWallets.wallets.find((w) => w.id === bankWalletId)?.derived_balance).toBe(850_000);
  });

  it('3. Moves funds on TRANSFER while keeping combined total balance unchanged', async () => {
    const res = await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'TRANSFER',
          wallet_id: bankWalletId,
          to_wallet_id: cashWalletId,
          amount: 300_000,
          merchant_or_title: 'ATM withdrawal',
          purchase_date: '2026-12-23',
          payment_date: '2026-12-23',
          status: 'PAID',
        },
        token,
      ),
    );
    expect(res.status).toBe(201);

    const walletsData = (await (
      await walletsGetHandler(jsonRequest('http://localhost/api/wallets', 'GET', undefined, token))
    ).json()) as { wallets: Array<{ id: string; derived_balance: number }> };

    const bankBal = walletsData.wallets.find((w) => w.id === bankWalletId)!.derived_balance;
    const cashBal = walletsData.wallets.find((w) => w.id === cashWalletId)!.derived_balance;
    expect(bankBal).toBe(700_000);
    expect(cashBal).toBe(300_000);
    expect(bankBal + cashBal).toBe(1_000_000);

    // Transfers must not inflate income or expense KPIs
    const ledgerData = (await (
      await transactionsGetHandler(
        jsonRequest('http://localhost/api/transactions', 'GET', undefined, token),
      )
    ).json()) as { kpi: { total_income_paid: number; total_expense_paid: number } };
    expect(ledgerData.kpi.total_income_paid).toBe(0);
    expect(ledgerData.kpi.total_expense_paid).toBe(0);
  });

  it('4. Removes transaction impact on VOID while preserving audit record with zero drift', async () => {
    const proofKey = `proofs/${userId}/${randomUUID()}.jpg`;
    const expRes = await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'EXPENSE',
          wallet_id: bankWalletId,
          amount: 75_000,
          merchant_or_title: 'Duplicate lunch entry',
          purchase_date: '2026-12-23',
          payment_date: '2026-12-23',
          status: 'PAID',
          proof_type: 'ITEM',
          proof_object_key: proofKey,
        },
        token,
      ),
    );
    const { transaction } = (await expRes.json()) as { transaction: { id: string } };

    // Void it
    const voidRes = await voidHandler(
      jsonRequest(`http://localhost/api/transactions/${transaction.id}/void`, 'PATCH', undefined, token),
      { params: Promise.resolve({ id: transaction.id }) },
    );
    expect(voidRes.status).toBe(200);

    // Balance restored to exact 1_000_000
    const walletsData = (await (
      await walletsGetHandler(jsonRequest('http://localhost/api/wallets', 'GET', undefined, token))
    ).json()) as { wallets: Array<{ id: string; derived_balance: number }> };
    expect(walletsData.wallets.find((w) => w.id === bankWalletId)?.derived_balance).toBe(1_000_000);

    // Record still exists in ledger with VOID status (never hard-deleted)
    const ledgerData = (await (
      await transactionsGetHandler(
        jsonRequest('http://localhost/api/transactions', 'GET', undefined, token),
      )
    ).json()) as {
      transactions: Array<{ id: string; status: string }>;
      kpi: { total_expense_paid: number };
    };
    expect(ledgerData.transactions).toHaveLength(1);
    expect(ledgerData.transactions[0]?.status).toBe('VOID');
    expect(ledgerData.kpi.total_expense_paid).toBe(0);
  });
});
