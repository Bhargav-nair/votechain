'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface RefreshState {
  /** Increments after every confirmed transaction. Data hooks refetch when it changes. */
  version: number;
  bump: () => void;
}

const RefreshContext = createContext<RefreshState | null>(null);

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((value) => value + 1), []);
  const value = useMemo(() => ({ version, bump }), [version, bump]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh(): RefreshState {
  const ctx = useContext(RefreshContext);
  if (!ctx) throw new Error('useRefresh must be used inside RefreshProvider.');
  return ctx;
}
