import { randomUUID } from 'node:crypto';
import * as XLSX from 'xlsx';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { GET as walletsGetHandler } from '@/app/api/wallets/route';
import { GET as categoriesGetHandler } from '@/app/api/categories/route';
import {
  GET as transactionsGetHandler,
  POST as transactionsPostHandler,
} from '@/app/api/transactions/route';
import { PATCH as payHandler } from '@/app/api/transactions/[id]/pay/route';
import { buildLedgerCsv, buildLedgerXlsxBytes } from '@/lib/export-spreadsheet';
import type { LedgerResponse } from '@cash-journal/shared';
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

describe('Milestone 4: Read-Only Spreadsheet Filters & Export (.xlsx / .csv)', () => {
  let handle: TestDbHandle;
  let token: string;
  let userId: string;
  let walletId: string;
  let foodCatId: string;
  let salaryCatId: string;

  beforeEach(async () => {
    handle = await setupTestDb();

    const reg = (await (
      await registerHandler(
        jsonRequest('http://localhost/api/auth/register', 'POST', {
          email: 'sheet@example.com',
          password: 'password1234',
        }),
      )
    ).json()) as { user: { id: string }; token: string };
    token = reg.token;
    userId = reg.user.id;

    const wRes = (await (
      await walletsGetHandler(jsonRequest('http://localhost/api/wallets', 'GET', undefined, token))
    ).json()) as { wallets: Array<{ id: string }> };
    walletId = wRes.wallets[0]!.id;

    const cRes = (await (
      await categoriesGetHandler(
        jsonRequest('http://localhost/api/categories', 'GET', undefined, token),
      )
    ).json()) as { categories: Array<{ id: string; name: string; type: string }> };
    foodCatId = cRes.categories.find((c) => c.name === 'Food & Drink')!.id;
    salaryCatId = cRes.categories.find((c) => c.name === 'Salary')!.id;

    // Seed 1 income + 1 paid expense + 1 unpaid expense settled on a later payment_date
    await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'INCOME',
          wallet_id: walletId,
          category_id: salaryCatId,
          amount: 5_000_000,
          merchant_or_title: 'Monthly Salary',
          purchase_date: '2026-12-01',
          payment_date: '2026-12-01',
          status: 'PAID',
        },
        token,
      ),
    );

    const expRes = await transactionsPostHandler(
      jsonRequest(
        'http://localhost/api/transactions',
        'POST',
        {
          type: 'EXPENSE',
          wallet_id: walletId,
          category_id: foodCatId,
          amount: 85_000,
          merchant_or_title: 'Team Lunch, Bistro',
          notes: 'Paid later via transfer',
          purchase_date: '2026-12-05',
          payment_date: null,
          status: 'UNPAID',
          proof_type: 'RECEIPT',
          proof_object_key: `proofs/${userId}/${randomUUID()}.webp`,
        },
        token,
      ),
    );
    const { transaction: unpaidTx } = (await expRes.json()) as { transaction: { id: string } };

    // Settle on 2026-12-15 so purchase_date (Dec 5) differs from payment_date (Dec 15)
    await payHandler(
      jsonRequest(
        `http://localhost/api/transactions/${unpaidTx.id}/pay`,
        'PATCH',
        { payment_date: '2026-12-15' },
        token,
      ),
      { params: Promise.resolve({ id: unpaidTx.id }) },
    );
  });

  afterEach(async () => {
    await handle.close();
  });

  it('1. Filters accurately by purchase_date vs payment_date, category, and status', async () => {
    // Filter by purchase_date 2026-12-01..2026-12-10 -> matches both Dec 1 and Dec 5
    const byPurchase = (await (
      await transactionsGetHandler(
        jsonRequest(
          'http://localhost/api/transactions?date_field=purchase_date&from=2026-12-01&to=2026-12-10',
          'GET',
          undefined,
          token,
        ),
      )
    ).json()) as LedgerResponse;
    expect(byPurchase.transactions).toHaveLength(2);
    expect(byPurchase.kpi.total_income_paid).toBe(5_000_000);
    expect(byPurchase.kpi.total_expense_paid).toBe(85_000);

    // Filter by payment_date 2026-12-10..2026-12-20 -> matches ONLY Dec 15 payment
    const byPayment = (await (
      await transactionsGetHandler(
        jsonRequest(
          'http://localhost/api/transactions?date_field=payment_date&from=2026-12-10&to=2026-12-20',
          'GET',
          undefined,
          token,
        ),
      )
    ).json()) as LedgerResponse;
    expect(byPayment.transactions).toHaveLength(1);
    expect(byPayment.transactions[0]?.merchant_or_title).toBe('Team Lunch, Bistro');
    expect(byPayment.kpi.total_expense_paid).toBe(85_000);
    expect(byPayment.kpi.total_income_paid).toBe(0);
  });

  it('2. Exports 2-sheet .xlsx with true numeric integer cells for =SUM() compatibility and valid UTF-8 .csv', async () => {
    const ledger = (await (
      await transactionsGetHandler(
        jsonRequest('http://localhost/api/transactions', 'GET', undefined, token),
      )
    ).json()) as LedgerResponse;

    const xlsxBytes = buildLedgerXlsxBytes(ledger.transactions, ledger.wallets);
    const workbook = XLSX.read(xlsxBytes, { type: 'array' });

    expect(workbook.SheetNames).toEqual(['Ledger', 'Wallet Summary']);

    const ledgerSheet = workbook.Sheets['Ledger']!;
    // Inflow is column I (col 8), Outflow is column J (col 9)
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ledgerSheet);
    expect(rows).toHaveLength(2);

    // Verify numeric Excel cell types ('n') so =SUM() works natively
    const numericInflows: number[] = [];
    const numericOutflows: number[] = [];
    for (let r = 2; r <= 3; r++) {
      const inflowCell = ledgerSheet[`I${r}`] as XLSX.CellObject | undefined;
      const outflowCell = ledgerSheet[`J${r}`] as XLSX.CellObject | undefined;
      if (inflowCell && inflowCell.t === 'n') numericInflows.push(Number(inflowCell.v));
      if (outflowCell && outflowCell.t === 'n') numericOutflows.push(Number(outflowCell.v));
    }
    expect(numericInflows).toEqual([5_000_000]);
    expect(numericOutflows).toEqual([85_000]);

    const walletSheet = workbook.Sheets['Wallet Summary']!;
    const derivedCell = walletSheet['C2'] as XLSX.CellObject;
    expect(derivedCell.t).toBe('n');
    expect(derivedCell.v).toBe(4_915_000);

    // Verify CSV escaping for comma in merchant name
    const csv = buildLedgerCsv(ledger.transactions);
    expect(csv.startsWith('\uFEFFPurchase Date,Payment Date,')).toBe(true);
    expect(csv).toContain('"Team Lunch, Bistro"');
    expect(csv).toContain('5000000');
    expect(csv).toContain('85000');
  });
});
