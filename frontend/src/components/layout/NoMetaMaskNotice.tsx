import { Wallet } from 'lucide-react';
import { buttonClassName } from '@/components/ui/Button';

const COPY = {
  vote: {
    title: 'MetaMask is required to vote',
    description:
      'You can browse elections and results without a wallet. Votes are signed transactions from your own wallet, so voting needs MetaMask installed.',
  },
  admin: {
    title: 'MetaMask is required for administration',
    description:
      'Election administrators sign every rule change, so the admin area works only with MetaMask installed. Browsing stays available without one.',
  },
} as const;

export function NoMetaMaskNotice({
  compact = false,
  audience = 'vote',
}: {
  compact?: boolean;
  audience?: 'vote' | 'admin';
}) {
  const copy = COPY[audience];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
          <Wallet className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-slate-900">{copy.title}</p>
          {!compact && (
            <p className="mt-0.5 text-sm text-slate-600">{copy.description}</p>
          )}
        </div>
      </div>
      <a
        href="https://metamask.io/download/"
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClassName({ variant: 'secondary', className: 'shrink-0' })}
      >
        Get MetaMask
      </a>
    </div>
  );
}
