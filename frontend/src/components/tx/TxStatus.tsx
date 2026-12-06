'use client';

import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, LoaderCircle, PenLine } from 'lucide-react';
import { shortHash, txUrl } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { TxState } from '@/types/votechain';

export interface TxStatusProps {
  state: TxState;
  hash: string | null;
  error: string | null;
  className?: string;
}

export function TxStatus({ state, hash, error, className }: TxStatusProps) {
  const explorer = hash ? txUrl(hash) : null;

  return (
    <div aria-live="polite" aria-atomic="true" className={cn('min-h-10', className)}>
      {state === 'signing' && (
        <StatusRow tone="indigo" icon={<PenLine className="h-5 w-5" aria-hidden="true" />}>
          Awaiting signature in your wallet
        </StatusRow>
      )}

      {state === 'pending' && (
        <StatusRow
          tone="amber"
          icon={<LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />}
        >
          <span>Pending confirmation</span>
          {hash && <HashLink hash={hash} url={explorer} />}
        </StatusRow>
      )}

      {state === 'confirmed' && (
        <StatusRow tone="emerald" icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}>
          <span>Confirmed on-chain</span>
          {hash && <HashLink hash={hash} url={explorer} />}
        </StatusRow>
      )}

      {state === 'failed' && (
        <StatusRow tone="rose" icon={<AlertCircle className="h-5 w-5" aria-hidden="true" />}>
          <span className="break-words">{error ?? 'The transaction failed.'}</span>
        </StatusRow>
      )}
    </div>
  );
}

function StatusRow({
  tone,
  icon,
  children,
}: {
  tone: 'indigo' | 'amber' | 'emerald' | 'rose';
  icon: ReactNode;
  children: ReactNode;
}) {
  const tones = {
    indigo: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    rose: 'border-rose-200 bg-rose-50 text-rose-800',
  };

  return (
    <div className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', tones[tone])}>
      <span className="mt-px shrink-0">{icon}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>
    </div>
  );
}

function HashLink({ hash, url }: { hash: string; url: string | null }) {
  if (!url) return <span className="font-mono text-xs">{shortHash(hash)}</span>;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
    >
      <span className="font-mono text-xs">{shortHash(hash)}</span>
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}
