'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useWallet } from '@/context/WalletContext';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { CHAIN_NAME } from '@/lib/config';

export function NetworkBanner() {
  const wallet = useWallet();
  const toast = useToast();
  const [switching, setSwitching] = useState(false);

  if (!wallet.isConnected || wallet.isCorrectNetwork) return null;

  const switchNetwork = async () => {
    setSwitching(true);
    try {
      await wallet.switchNetwork();
    } catch (err) {
      toast.show({
        tone: 'error',
        title: 'Could not switch network',
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div role="alert" className="border-b border-amber-200 bg-amber-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-start gap-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            Your wallet is on chain {wallet.chainId ?? 'unknown'}. This app runs on{' '}
            <span className="font-medium">{CHAIN_NAME}</span>. Browsing still works, but
            transactions require the correct network.
          </span>
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void switchNetwork()}
          loading={switching}
        >
          Switch to {CHAIN_NAME}
        </Button>
      </div>
    </div>
  );
}
