import type { TransactionItem, WalletWithBalance } from '@cash-journal/shared';
import * as XLSX from 'xlsx';

function formatWalletCell(tx: TransactionItem): string {
  if (tx.type === 'TRANSFER' && tx.to_wallet_name) {
    return `${tx.wallet_name} -> ${tx.to_wallet_name}`;
  }
  return tx.wallet_name;
}

function getInflowNumeric(tx: TransactionItem): number | '' {
  if (tx.status === 'VOID') return '';
  return tx.type === 'INCOME' ? tx.amount : '';
}

function getOutflowNumeric(tx: TransactionItem): number | '' {
  if (tx.status === 'VOID') return '';
  return tx.type === 'EXPENSE' ? tx.amount : '';
}

/**
 * Generates a 2-sheet Excel (.xlsx) workbook:
 * - Sheet 1 ("Ledger"): numeric integer Inflow/Outflow columns so =SUM() works natively.
 * - Sheet 2 ("Wallet Summary"): initial & ledger-derived wallet balances as true integers.
 */
export function buildLedgerWorkbook(
  transactions: TransactionItem[],
  wallets: WalletWithBalance[],
): XLSX.WorkBook {
  const ledgerRows = transactions.map((tx) => ({
    'Purchase Date': tx.purchase_date,
    'Payment Date': tx.payment_date ?? '-',
    Status: tx.status,
    Type: tx.type,
    Wallet: formatWalletCell(tx),
    Category: tx.category_name ?? '-',
    'Merchant / Title': tx.merchant_or_title,
    Notes: tx.notes ?? '',
    Inflow: getInflowNumeric(tx),
    Outflow: getOutflowNumeric(tx),
    'Proof Type': tx.proof_type ?? '-',
    Source: tx.source,
  }));

  const ledgerSheet = XLSX.utils.json_to_sheet(ledgerRows, {
    header: [
      'Purchase Date',
      'Payment Date',
      'Status',
      'Type',
      'Wallet',
      'Category',
      'Merchant / Title',
      'Notes',
      'Inflow',
      'Outflow',
      'Proof Type',
      'Source',
    ],
  });

  const walletRows = wallets.map((w) => ({
    Wallet: w.name,
    'Initial Balance': w.initial_balance,
    'Derived Balance': w.derived_balance,
    Status: w.is_archived ? 'Archived' : 'Active',
  }));

  const walletSheet = XLSX.utils.json_to_sheet(walletRows, {
    header: ['Wallet', 'Initial Balance', 'Derived Balance', 'Status'],
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ledgerSheet, 'Ledger');
  XLSX.utils.book_append_sheet(wb, walletSheet, 'Wallet Summary');
  return wb;
}

export function buildLedgerXlsxBytes(
  transactions: TransactionItem[],
  wallets: WalletWithBalance[],
): Uint8Array {
  const wb = buildLedgerWorkbook(transactions, wallets);
  const raw = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(raw);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a UTF-8 CSV string reflecting active filtered ledger rows.
 */
export function buildLedgerCsv(transactions: TransactionItem[]): string {
  const headers = [
    'Purchase Date',
    'Payment Date',
    'Status',
    'Type',
    'Wallet',
    'Category',
    'Merchant / Title',
    'Notes',
    'Inflow',
    'Outflow',
    'Proof Type',
    'Source',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const tx of transactions) {
    const row = [
      tx.purchase_date,
      tx.payment_date ?? '-',
      tx.status,
      tx.type,
      formatWalletCell(tx),
      tx.category_name ?? '-',
      tx.merchant_or_title,
      tx.notes ?? '',
      getInflowNumeric(tx),
      getOutflowNumeric(tx),
      tx.proof_type ?? '-',
      tx.source,
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
