'use client';

import { formatIdr, type LedgerKpiSummary, type WalletWithBalance } from '@cash-journal/shared';

interface KpiSummaryBarProps {
  kpi: LedgerKpiSummary;
  wallets: WalletWithBalance[];
}

export function KpiSummaryBar({ kpi, wallets }: KpiSummaryBarProps) {
  const combinedWalletBalance = wallets.reduce((acc, w) => acc + w.derived_balance, 0);

  return (
    <section aria-label="Ledger summary and wallet balances" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="kpi-band">
        <div className="kpi-card">
          <span className="kpi-label">Income (Paid)</span>
          <span className="kpi-value kpi-value--positive tabular-num">
            {formatIdr(kpi.total_income_paid)}
          </span>
          <span className="kpi-sub">Matches active filters</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Expense (Paid)</span>
          <span className="kpi-value tabular-num">{formatIdr(kpi.total_expense_paid)}</span>
          <span className="kpi-sub">Matches active filters</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Unpaid Liabilities</span>
          <span
            className={`kpi-value tabular-num ${kpi.total_unpaid > 0 ? 'kpi-value--warning' : ''}`}
          >
            {formatIdr(kpi.total_unpaid)}
          </span>
          <span className="kpi-sub">Pending settlement on mobile</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Combined Wallet Balance</span>
          <span className="kpi-value tabular-num">{formatIdr(combinedWalletBalance)}</span>
          <span className="kpi-sub">
            Derived from all-time paid ledger ({kpi.transaction_count} filtered rows)
          </span>
        </div>
      </div>

      <div className="wallet-strip" aria-label="Derived balances per wallet">
        <span className="wallet-strip-title">Wallets (All-Time Paid):</span>
        {wallets.length === 0 ? (
          <span className="kpi-sub">No active wallets</span>
        ) : (
          wallets.map((wallet) => (
            <div key={wallet.id} className="wallet-pill">
              <span className="wallet-pill-name">
                {wallet.name}
                {wallet.is_archived ? ' (Archived)' : ''}
              </span>
              <span className="wallet-pill-balance tabular-num">
                {formatIdr(wallet.derived_balance)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
