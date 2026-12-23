'use client';

import {
  formatCalendarDate,
  formatIdr,
  type LedgerSortField,
  type TransactionItem,
} from '@cash-journal/shared';

interface LedgerGridProps {
  transactions: TransactionItem[];
  loading: boolean;
  error: string | null;
  hasActiveFilters: boolean;
  density: 'compact' | 'normal';
  sortBy: LedgerSortField;
  sortDir: 'asc' | 'desc';
  sortAnnouncement: string;
  page: number;
  totalPages: number;
  totalRows: number;
  onSort: (field: LedgerSortField, label: string) => void;
  onSelectProof: (tx: TransactionItem) => void;
  onPageChange: (nextPage: number) => void;
  onRetry: () => void;
  onClearFilters: () => void;
}

function StatusBadge({ status }: { status: TransactionItem['status'] }) {
  const cls =
    status === 'PAID'
      ? 'status-badge status-badge--paid'
      : status === 'UNPAID'
        ? 'status-badge status-badge--unpaid'
        : 'status-badge status-badge--void';
  const label = status === 'PAID' ? 'Paid' : status === 'UNPAID' ? 'Unpaid' : 'Void';
  return <span className={cls}>{label}</span>;
}

function formatTypeLabel(type: TransactionItem['type']): string {
  if (type === 'INCOME') return 'Income';
  if (type === 'EXPENSE') return 'Expense';
  return 'Transfer';
}

export function LedgerGrid({
  transactions,
  loading,
  error,
  hasActiveFilters,
  density,
  sortBy,
  sortDir,
  sortAnnouncement,
  page,
  totalPages,
  totalRows,
  onSort,
  onSelectProof,
  onPageChange,
  onRetry,
  onClearFilters,
}: LedgerGridProps) {
  function ariaSortFor(field: LedgerSortField): 'ascending' | 'descending' | undefined {
    if (sortBy !== field) return undefined;
    return sortDir === 'asc' ? 'ascending' : 'descending';
  }

  function indicatorFor(field: LedgerSortField): string {
    if (sortBy !== field) return '';
    return sortDir === 'asc' ? 'ASC' : 'DESC';
  }

  return (
    <section className="sheet-container" aria-labelledby="ledger-region-heading">
      <h2 id="ledger-region-heading" className="sr-only">
        Read-only personal cash ledger spreadsheet
      </h2>
      <div role="status" className="sr-only">
        {sortAnnouncement}
      </div>

      {error ? (
        <div className="state-panel" role="alert">
          <h3 className="state-title">Could not load ledger entries</h3>
          <p className="state-description">{error}</p>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="state-panel" role="status">
          <h3 className="state-title">Loading ledger entries...</h3>
          <p className="state-description">
            Fetching transactions and derived wallet balances from the ledger.
          </p>
        </div>
      ) : transactions.length === 0 ? (
        <div className="state-panel">
          {hasActiveFilters ? (
            <>
              <h3 className="state-title">No matching transactions</h3>
              <p className="state-description">
                No entries match your active date, wallet, category, status, or keyword filters.
              </p>
              <button type="button" className="btn btn-primary" onClick={onClearFilters}>
                Clear filters
              </button>
            </>
          ) : (
            <>
              <h3 className="state-title">Your cash ledger is empty</h3>
              <p className="state-description">
                Desktop Web is strictly read-only. Log expenses with visual proof from the
                CashJournal mobile app or your linked Telegram bot, and they will appear here
                automatically.
              </p>
            </>
          )}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="ledger-region-heading"
          className="table-wrapper"
        >
          <table className="ledger-table" data-density={density}>
            <caption className="sr-only">
              Proof-based personal cash journal read-only ledger
            </caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={ariaSortFor('purchase_date')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('purchase_date', 'Purchase Date')}
                  >
                    <span>Purchase Date</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('purchase_date')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('payment_date')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('payment_date', 'Payment Date')}
                  >
                    <span>Payment Date</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('payment_date')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('status')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('status', 'Status')}
                  >
                    <span>Status</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('status')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('type')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('type', 'Type')}
                  >
                    <span>Type</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('type')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('wallet')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('wallet', 'Wallet')}
                  >
                    <span>Wallet</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('wallet')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('category')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('category', 'Category')}
                  >
                    <span>Category</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('category')}
                    </span>
                  </button>
                </th>
                <th scope="col" aria-sort={ariaSortFor('merchant_or_title')}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-description="Sortable"
                    onClick={() => onSort('merchant_or_title', 'Merchant / Title')}
                  >
                    <span>Merchant / Title</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('merchant_or_title')}
                    </span>
                  </button>
                </th>
                <th scope="col">Notes</th>
                <th scope="col" aria-sort={ariaSortFor('amount')}>
                  <button
                    type="button"
                    className="sort-button sort-button--num"
                    aria-description="Sortable"
                    onClick={() => onSort('amount', 'Inflow')}
                  >
                    <span>Inflow</span>
                    <span className="sort-indicator" aria-hidden="true">
                      {indicatorFor('amount')}
                    </span>
                  </button>
                </th>
                <th scope="col">
                  <div style={{ textAlign: 'end' }}>Outflow</div>
                </th>
                <th scope="col">Proof</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => {
                const isVoid = tx.status === 'VOID';
                const walletDisplay =
                  tx.type === 'TRANSFER' && tx.to_wallet_name
                    ? `${tx.wallet_name} -> ${tx.to_wallet_name}`
                    : tx.wallet_name;

                return (
                  <tr key={tx.id}>
                    <td className="cell-date tabular-num" data-value={tx.purchase_date}>
                      {formatCalendarDate(tx.purchase_date)}
                    </td>
                    <td className="cell-date tabular-num" data-value={tx.payment_date ?? ''}>
                      {formatCalendarDate(tx.payment_date)}
                    </td>
                    <td>
                      <StatusBadge status={tx.status} />
                    </td>
                    <td>{formatTypeLabel(tx.type)}</td>
                    <td>{walletDisplay}</td>
                    <td>{tx.category_name ?? '-'}</td>
                    <td className={isVoid ? 'cell-void' : undefined}>{tx.merchant_or_title}</td>
                    <td className="cell-notes" title={tx.notes ?? undefined}>
                      {tx.notes ?? '-'}
                    </td>
                    <td
                      className={`cell-num tabular-num ${
                        tx.type === 'INCOME'
                          ? isVoid
                            ? 'cell-void'
                            : 'cell-inflow'
                          : ''
                      }`}
                      data-value={tx.type === 'INCOME' ? tx.amount : 0}
                    >
                      {tx.type === 'INCOME' ? formatIdr(tx.amount, { withPrefix: false }) : '-'}
                    </td>
                    <td
                      className={`cell-num tabular-num ${
                        tx.type === 'EXPENSE'
                          ? isVoid
                            ? 'cell-void'
                            : 'cell-outflow'
                          : ''
                      }`}
                      data-value={tx.type === 'EXPENSE' ? tx.amount : 0}
                    >
                      {tx.type === 'EXPENSE' ? formatIdr(tx.amount, { withPrefix: false }) : '-'}
                    </td>
                    <td>
                      {tx.proof_object_key ? (
                        <button
                          type="button"
                          className="proof-btn"
                          onClick={() => onSelectProof(tx)}
                        >
                          {tx.proof_type ?? 'VIEW'}
                        </button>
                      ) : (
                        <span style={{ color: 'var(--surface-text-muted)' }}>-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="sheet-footer">
        <span className="tabular-num">
          Page {page} of {totalPages} ({totalRows} total matching entries)
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="btn"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
