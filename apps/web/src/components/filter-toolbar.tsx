'use client';

import type {
  CategoryItem,
  TransactionStatus,
  TransactionType,
  WalletWithBalance,
} from '@cash-journal/shared';

export interface LedgerFilterState {
  date_field: 'purchase_date' | 'payment_date';
  from: string;
  to: string;
  wallet_id: string;
  category_id: string;
  type: '' | TransactionType;
  status: '' | TransactionStatus;
  q: string;
}

export const INITIAL_FILTERS: LedgerFilterState = {
  date_field: 'purchase_date',
  from: '',
  to: '',
  wallet_id: '',
  category_id: '',
  type: '',
  status: '',
  q: '',
};

interface FilterToolbarProps {
  filters: LedgerFilterState;
  wallets: WalletWithBalance[];
  categories: CategoryItem[];
  density: 'compact' | 'normal';
  exporting: boolean;
  hasActiveFilters: boolean;
  onChangeFilter: <K extends keyof LedgerFilterState>(key: K, value: LedgerFilterState[K]) => void;
  onClearFilters: () => void;
  onToggleDensity: () => void;
  onExportXlsx: () => void;
  onExportCsv: () => void;
}

export function FilterToolbar({
  filters,
  wallets,
  categories,
  density,
  exporting,
  hasActiveFilters,
  onChangeFilter,
  onClearFilters,
  onToggleDensity,
  onExportXlsx,
  onExportCsv,
}: FilterToolbarProps) {
  return (
    <section className="toolbar" aria-label="Ledger filters and spreadsheet export">
      <div className="toolbar-group">
        <div className="field-control">
          <label htmlFor="filter-date-field" className="field-label">
            Date Basis
          </label>
          <select
            id="filter-date-field"
            className="select-control"
            value={filters.date_field}
            onChange={(e) =>
              onChangeFilter('date_field', e.target.value as 'purchase_date' | 'payment_date')
            }
          >
            <option value="purchase_date">Purchase Date</option>
            <option value="payment_date">Payment Date</option>
          </select>
        </div>

        <div className="field-control">
          <label htmlFor="filter-from" className="field-label">
            From
          </label>
          <input
            id="filter-from"
            type="date"
            className="input-control tabular-num"
            value={filters.from}
            onChange={(e) => onChangeFilter('from', e.target.value)}
          />
        </div>

        <div className="field-control">
          <label htmlFor="filter-to" className="field-label">
            To
          </label>
          <input
            id="filter-to"
            type="date"
            className="input-control tabular-num"
            value={filters.to}
            onChange={(e) => onChangeFilter('to', e.target.value)}
          />
        </div>

        <div className="field-control">
          <label htmlFor="filter-wallet" className="field-label">
            Wallet
          </label>
          <select
            id="filter-wallet"
            className="select-control"
            value={filters.wallet_id}
            onChange={(e) => onChangeFilter('wallet_id', e.target.value)}
          >
            <option value="">All Wallets</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-control">
          <label htmlFor="filter-category" className="field-label">
            Category
          </label>
          <select
            id="filter-category"
            className="select-control"
            value={filters.category_id}
            onChange={(e) => onChangeFilter('category_id', e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type === 'INCOME' ? 'Income' : 'Expense'})
              </option>
            ))}
          </select>
        </div>

        <div className="field-control">
          <label htmlFor="filter-type" className="field-label">
            Type
          </label>
          <select
            id="filter-type"
            className="select-control"
            value={filters.type}
            onChange={(e) => onChangeFilter('type', e.target.value as '' | TransactionType)}
          >
            <option value="">All Types</option>
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
            <option value="TRANSFER">Transfer</option>
          </select>
        </div>

        <div className="field-control">
          <label htmlFor="filter-status" className="field-label">
            Status
          </label>
          <select
            id="filter-status"
            className="select-control"
            value={filters.status}
            onChange={(e) => onChangeFilter('status', e.target.value as '' | TransactionStatus)}
          >
            <option value="">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="UNPAID">Unpaid</option>
            <option value="VOID">Void</option>
          </select>
        </div>

        <div className="field-control">
          <label htmlFor="filter-search" className="field-label">
            Search
          </label>
          <input
            id="filter-search"
            type="search"
            className="input-control input-search"
            placeholder="Merchant or notes..."
            value={filters.q}
            onChange={(e) => onChangeFilter('q', e.target.value)}
          />
        </div>

        {hasActiveFilters ? (
          <div className="field-control" style={{ justifyContent: 'flex-end' }}>
            <span className="field-label" aria-hidden="true">
              &nbsp;
            </span>
            <button type="button" className="btn btn-ghost" onClick={onClearFilters}>
              Clear filters
            </button>
          </div>
        ) : null}
      </div>

      <div className="toolbar-group" style={{ alignSelf: 'flex-end' }}>
        <button type="button" className="btn" onClick={onToggleDensity}>
          Rows: {density === 'compact' ? 'Compact' : 'Normal'}
        </button>
        <button type="button" className="btn" disabled={exporting} onClick={onExportCsv}>
          Export .csv
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={exporting}
          onClick={onExportXlsx}
        >
          {exporting ? 'Exporting...' : 'Export .xlsx'}
        </button>
      </div>
    </section>
  );
}
