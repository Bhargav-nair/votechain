'use client';

import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/Toast';
import { WalletProvider } from '@/context/WalletContext';
import { RefreshProvider } from '@/context/RefreshContext';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <RefreshProvider>
        <WalletProvider>{children}</WalletProvider>
      </RefreshProvider>
    </ToastProvider>
  );
}
