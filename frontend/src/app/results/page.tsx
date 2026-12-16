'use client';

import Link from 'next/link';
import { BarChart3, Inbox, ServerCrash } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button, buttonClassName } from '@/components/ui/Button';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useElections } from '@/hooks/useElections';
import { useNow } from '@/hooks/useNow';
import { formatDateTime, getDisplayPhase } from '@/lib/format';
import { IS_DEPLOYED } from '@/lib/config';
import { Phase } from '@/types/votechain';

export default function ResultsIndexPage() {
  const elections = useElections();
  const now = useNow();

  const ended = (elections.data ?? [])
    .map((election) => ({
      election,
      phase: getDisplayPhase(election, now),
    }))
    .filter(({ phase }) => phase === Phase.Ended);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Results
        </h1>
        <p className="text-slate-600">
          Final tallies for completed elections, independently verifiable on-chain.
        </p>
      </header>

      {elections.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      ) : elections.error ? (
        <EmptyState
          tone="error"
          icon={<ServerCrash className="h-6 w-6" aria-hidden="true" />}
          title="Could not load results"
          description={elections.error}
          action={
            <Button variant="secondary" onClick={elections.refetch}>
              Try again
            </Button>
          }
        />
      ) : ended.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title="No completed elections"
          description="Completed election results will appear here."
          action={
            <Link href="/" className={buttonClassName({ variant: 'secondary' })}>
              Browse elections
            </Link>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ended.map(({ election, phase }, index) => (
            <li
              key={election.id.toString()}
              className="animate-rise"
              style={{ animationDelay: `${index * 80}ms` }}
            >
              <Card padded={false} className="card-interactive group h-full">
                <Link
                  href={`/elections/${election.id}/results`}
                  className="flex h-full flex-col rounded-xl p-6 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="line-clamp-2 text-base font-semibold text-slate-900">
                      {election.title}
                    </h2>
                    <PhaseBadge phase={phase} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <BallotModeBadge mode={election.ballotMode} />
                    <span className="text-xs text-slate-600">
                      {election.totalVotes.toString()} votes
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
                    <span className="text-slate-600">Ended {formatDateTime(election.endTime)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-indigo-600 transition-transform duration-200 group-hover:translate-x-1">
                      <BarChart3 className="h-4 w-4" aria-hidden="true" />
                      View
                    </span>
                  </div>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
