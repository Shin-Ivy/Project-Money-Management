'use client';

import {
  getTodayWibIsoDate,
  type CategoryItem,
  type LedgerResponse,
  type LedgerSortField,
  type TransactionItem,
} from '@cash-journal/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { buildLedgerCsv, buildLedgerXlsxBytes } from '@/lib/export-spreadsheet';
import {
  FilterToolbar,
  INITIAL_FILTERS,
  type LedgerFilterState,
} from './filter-toolbar';
import { KpiSummaryBar } from './kpi-summary-bar';
import { LedgerGrid } from './ledger-grid';
import { ProofLightboxDialog } from './proof-lightbox-dialog';
import { ThemeToggle } from './theme-toggle';

interface SpreadsheetWorkspaceProps {
  userEmail: string;
  initialLedger: LedgerResponse;
  categories: CategoryItem[];
}

function buildSearchParams(
  filters: LedgerFilterState,
  sortBy: LedgerSortField,
  sortDir: 'asc' | 'desc',
  page: number,
  limit: number,
): URLSearchParams {
  const params = new URLSearchParams();
  params.set('date_field', filters.date_field);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.wallet_id) params.set('wallet_id', filters.wallet_id);
  if (filters.category_id) params.set('category_id', filters.category_id);
  if (filters.type) params.set('type', filters.type);
  if (filters.status) params.set('status', filters.status);
  if (filters.q.trim()) params.set('q', filters.q.trim());
  params.set('sort_by', sortBy);
  params.set('sort_dir', sortDir);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return params;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function SpreadsheetWorkspace({
  userEmail,
  initialLedger,
  categories,
}: SpreadsheetWorkspaceProps) {
  const router = useRouter();
  const [ledger, setLedger] = useState<LedgerResponse>(initialLedger);
  const [filters, setFilters] = useState<LedgerFilterState>(INITIAL_FILTERS);
  const [sortBy, setSortBy] = useState<LedgerSortField>('purchase_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [page, setPage] = useState(1);
  const [density, setDensity] = useState<'compact' | 'normal'>('compact');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [activeProofTx, setActiveProofTx] = useState<TransactionItem | null>(null);
  const [isInitialMount, setIsInitialMount] = useState(true);

  const hasActiveFilters = useMemo(() => {
    return Boolean(
      filters.from ||
        filters.to ||
        filters.wallet_id ||
        filters.category_id ||
        filters.type ||
        filters.status ||
        filters.q.trim() ||
        filters.date_field !== 'purchase_date',
    );
  }, [filters]);

  const fetchLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = buildSearchParams(filters, sortBy, sortDir, page, 100);
      const res = await fetch(`/api/transactions?${params.toString()}`);
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const data = (await res.json()) as LedgerResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to fetch ledger.');
      }
      setLedger(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected network error.');
    } finally {
      setLoading(false);
    }
  }, [filters, sortBy, sortDir, page, router]);

  useEffect(() => {
    if (isInitialMount) {
      setIsInitialMount(false);
      return;
    }
    const timer = setTimeout(() => {
      void fetchLedger();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchLedger, isInitialMount]);

  function handleFilterChange<K extends keyof LedgerFilterState>(
    key: K,
    value: LedgerFilterState[K],
  ) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }

  function handleClearFilters() {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  }

  function handleSort(field: LedgerSortField, label: string) {
    const nextDir: 'asc' | 'desc' =
      sortBy === field ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc';
    setSortBy(field);
    setSortDir(nextDir);
    setPage(1);
    setSortAnnouncement(
      `Sorted by ${label}, ${nextDir === 'asc' ? 'ascending' : 'descending'}`,
    );
  }

  async function fetchAllFilteredForExport(): Promise<LedgerResponse> {
    const params = buildSearchParams(filters, sortBy, sortDir, 1, 500);
    const res = await fetch(`/api/transactions?${params.toString()}`);
    if (!res.ok) {
      throw new Error('Failed to load filtered transactions for export.');
    }
    return (await res.json()) as LedgerResponse;
  }

  async function handleExportXlsx() {
    setExporting(true);
    try {
      const full = await fetchAllFilteredForExport();
      const bytes = buildLedgerXlsxBytes(full.transactions, full.wallets);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      triggerBrowserDownload(blob, `cash-journal-${getTodayWibIsoDate()}.xlsx`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export to .xlsx failed.');
    } finally {
      setExporting(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const full = await fetchAllFilteredForExport();
      const csv = buildLedgerCsv(full.transactions);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      triggerBrowserDownload(blob, `cash-journal-${getTodayWibIsoDate()}.csv`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export to .csv failed.');
    } finally {
      setExporting(false);
    }
  }

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <span className="brand-wordmark">CashJournal</span>
          <span className="readonly-tag">Read-Only Spreadsheet Companion</span>
        </div>
        <div className="topbar-actions">
          <span className="user-email">{userEmail}</span>
          <ThemeToggle />
          <button type="button" className="btn" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="workspace-main">
        <KpiSummaryBar kpi={ledger.kpi} wallets={ledger.wallets} />

        <FilterToolbar
          filters={filters}
          wallets={ledger.wallets}
          categories={categories}
          density={density}
          exporting={exporting}
          hasActiveFilters={hasActiveFilters}
          onChangeFilter={handleFilterChange}
          onClearFilters={handleClearFilters}
          onToggleDensity={() => setDensity((d) => (d === 'compact' ? 'normal' : 'compact'))}
          onExportXlsx={handleExportXlsx}
          onExportCsv={handleExportCsv}
        />

        <LedgerGrid
          transactions={ledger.transactions}
          loading={loading}
          error={error}
          hasActiveFilters={hasActiveFilters}
          density={density}
          sortBy={sortBy}
          sortDir={sortDir}
          sortAnnouncement={sortAnnouncement}
          page={ledger.pagination.page}
          totalPages={ledger.pagination.total_pages}
          totalRows={ledger.pagination.total}
          onSort={handleSort}
          onSelectProof={setActiveProofTx}
          onPageChange={setPage}
          onRetry={fetchLedger}
          onClearFilters={handleClearFilters}
        />
      </main>

      <ProofLightboxDialog
        transaction={activeProofTx}
        onClose={() => setActiveProofTx(null)}
      />
    </div>
  );
}
