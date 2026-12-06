'use client';

import { useState } from 'react';
import { ChevronDown, LogOut, Wallet } from 'lucide-react';
import { useWallet } from '@/context/WalletContext';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { shortAddress } from '@/lib/format';
import { CHAIN_NAME } from '@/lib/config';
import { cn } from '@/lib/cn';

export function WalletButton({ className }: { className?: string }) {
  const wallet = useWallet();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const connect = async () => {
    try {
      await wallet.connect();
    } catch (err) {
      toast.show({
        tone: 'error',
        title: 'Could not connect',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  if (wallet.isInitialising) {
    return (
      <div
        className={cn('h-10 w-36 animate-pulse rounded-lg bg-slate-200', className)}
        aria-hidden="true"
      />
    );
  }

  if (!wallet.hasMetaMask) {
    return (
      <a
        href="https://metamask.io/download/"
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50',
          'focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none',
          className,
        )}
      >
        <Wallet className="h-5 w-5" aria-hidden="true" />
        Install MetaMask
      </a>
    );
  }

  if (!wallet.isConnected) {
    return (
      <Button
        className={className}
        onClick={() => void connect()}
        loading={wallet.isConnecting}
        leftIcon={<Wallet className="h-5 w-5" aria-hidden="true" />}
      >
        Connect Wallet
      </Button>
    );
  }

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            wallet.isCorrectNetwork ? 'bg-emerald-500' : 'bg-rose-500',
          )}
          aria-hidden="true"
        />
        <span className="font-mono">{shortAddress(wallet.account)}</span>
        <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-56 animate-[fade-in_150ms_ease-out] rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          <div className="px-3 py-2 text-xs text-slate-600">
            {wallet.isCorrectNetwork ? `Connected to ${CHAIN_NAME}` : 'Wrong network'}
            {wallet.isAdmin && <span className="ml-1 text-indigo-700">· Admin</span>}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              wallet.disconnect();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-900 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
