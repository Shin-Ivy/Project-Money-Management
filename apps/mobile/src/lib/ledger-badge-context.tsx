import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface LedgerBadgeContextValue {
  unpaidCount: number;
  setUnpaidCount: (count: number) => void;
}

const LedgerBadgeContext = createContext<LedgerBadgeContextValue | null>(null);

export function LedgerBadgeProvider({ children }: { children: ReactNode }) {
  const [unpaidCount, setUnpaidCount] = useState(0);
  const value = useMemo(() => ({ unpaidCount, setUnpaidCount }), [unpaidCount]);
  return <LedgerBadgeContext.Provider value={value}>{children}</LedgerBadgeContext.Provider>;
}

export function useLedgerBadge(): LedgerBadgeContextValue {
  const ctx = useContext(LedgerBadgeContext);
  if (!ctx) {
    throw new Error('useLedgerBadge must be used within LedgerBadgeProvider');
  }
  return ctx;
}
