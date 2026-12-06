'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { addressUrl, shortAddress } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface AddressChipProps {
  address: string;
  full?: boolean;
  label?: string;
  className?: string;
}

export function AddressChip({ address, full = false, label, className }: AddressChipProps) {
  const [copied, setCopied] = useState(false);
  const explorer = addressUrl(address);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1 pr-1 pl-2.5 text-sm',
        className,
      )}
    >
      {label && <span className="mr-1 text-slate-500">{label}</span>}
      <span className={cn('font-mono text-slate-900', full && 'truncate')} title={address}>
        {full ? address : shortAddress(address)}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? 'Address copied' : 'Copy address'}
        className="rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        {copied ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      {explorer && (
        <a
          href={explorer}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View address on block explorer"
          className="rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <span className="sr-only" role="status">
        {copied ? 'Address copied to clipboard' : ''}
      </span>
    </span>
  );
}
