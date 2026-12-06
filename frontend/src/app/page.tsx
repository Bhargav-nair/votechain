'use client';

import { ArrowRight, ShieldCheck } from 'lucide-react';
import { buttonClassName } from '@/components/ui/Button';
import { HomeStats } from '@/components/elections/HomeStats';
import { ElectionList } from '@/components/elections/ElectionList';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { WalletButton } from '@/components/layout/WalletButton';
import { useElections } from '@/hooks/useElections';
import { IS_DEPLOYED, PROTOTYPE_NOTICE } from '@/lib/config';

export default function HomePage() {
  const elections = useElections();

  return (
    <div className="flex flex-col gap-10">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white px-6 py-10 shadow-sm sm:px-10 sm:py-14">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-600/20 ring-inset">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verifiable on-chain voting
          </span>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Institutional elections you can audit, line by line.
          </h1>

          <p className="mt-4 text-base text-slate-600 sm:text-lg">
            Administrators approve voters off-chain. The smart contract enforces election periods,
            eligibility and one vote per registered wallet.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <WalletButton />
            <a href="#elections-heading" className={buttonClassName({ variant: 'secondary' })}>
              Browse elections
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </a>
          </div>

          <p className="mt-4 text-xs text-slate-500">{PROTOTYPE_NOTICE}.</p>
        </div>
      </section>

      {!IS_DEPLOYED ? (
        <NotDeployedNotice />
      ) : (
        <>
          <HomeStats elections={elections} />
          <ElectionList elections={elections} />
        </>
      )}
    </div>
  );
}
