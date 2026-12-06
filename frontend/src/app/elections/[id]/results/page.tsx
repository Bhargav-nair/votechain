'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft, Clock, FileX2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button, buttonClassName } from '@/components/ui/Button';
import { Countdown } from '@/components/ui/Countdown';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { ResultsView } from '@/components/results/ResultsView';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useElection, parseElectionId } from '@/hooks/useElection';
import { useCandidates } from '@/hooks/useCandidates';
import { useResults } from '@/hooks/useResults';
import { useNow } from '@/hooks/useNow';
import { formatDateTime, getDisplayPhase, resultsAvailableAt } from '@/lib/format';
import { IS_DEPLOYED } from '@/lib/config';
import { BallotMode, Phase } from '@/types/votechain';

export default function ElectionResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const electionId = parseElectionId(id);
  const now = useNow();

  const election = useElection(electionId);
  const data = election.data;
  const phase = data ? getDisplayPhase(data, now) : null;
  const ended = phase === Phase.Ended;

  const candidates = useCandidates(electionId);
  const results = useResults(electionId, ended);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;
  if (electionId === null) return <InvalidResult />;

  if (election.isLoading) return <ResultsSkeleton />;

  if (election.error) {
    return (
      <EmptyState
        tone="error"
        icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
        title="Could not load the election"
        description={election.error}
        action={
          <Button variant="secondary" onClick={election.refetch}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!data || phase === null) return <InvalidResult />;

  const availableAt = resultsAvailableAt(data);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/elections/${data.id}`}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to election
      </Link>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge phase={phase} />
          <BallotModeBadge mode={data.ballotMode} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {data.title}: Results
        </h1>
      </header>

      {phase === Phase.Cancelled ? (
        <EmptyState
          icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
          title="Election cancelled"
          description="This election was cancelled, so no result can be declared."
          action={
            <Link
              href={`/elections/${data.id}`}
              className={buttonClassName({ variant: 'secondary' })}
            >
              Back to election
            </Link>
          }
        />
      ) : !ended ? (
        <Card className="flex flex-col items-center gap-4 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Results are not available yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {data.ballotMode === BallotMode.Sealed
                ? 'Sealed votes remain hidden until the reveal window closes.'
                : 'Results are available when voting closes.'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Available after {formatDateTime(availableAt)}.
            </p>
          </div>
          <Countdown target={availableAt} label="Available in" />
        </Card>
      ) : candidates.isLoading || results.isLoading ? (
        <ResultsSkeleton compact />
      ) : candidates.error || results.error ? (
        <EmptyState
          tone="error"
          icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
          title="Could not load results"
          description={candidates.error ?? results.error ?? 'Unknown error'}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                candidates.refetch();
                results.refetch();
              }}
            >
              Try again
            </Button>
          }
        />
      ) : results.data ? (
        <ResultsView election={data} candidates={candidates.data ?? []} results={results.data} />
      ) : (
        <ResultsSkeleton compact />
      )}
    </div>
  );
}

function InvalidResult() {
  return (
    <EmptyState
      icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
      title="Election not found"
      description="This election does not exist, so there are no results to show."
      action={
        <Link href="/" className={buttonClassName({ variant: 'secondary' })}>
          Back to elections
        </Link>
      }
    />
  );
}

function ResultsSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      {!compact && (
        <>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-9 w-2/3" />
        </>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Card>
        <div className="flex flex-col gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-full rounded-full" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
