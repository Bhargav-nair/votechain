'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileX2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button, buttonClassName } from '@/components/ui/Button';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { Countdown } from '@/components/ui/Countdown';
import { AddressChip } from '@/components/ui/AddressChip';
import { ElectionActions } from '@/components/elections/ElectionActions';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useElection, parseElectionId } from '@/hooks/useElection';
import { useCandidates } from '@/hooks/useCandidates';
import { useVoterStatus } from '@/hooks/useVoterStatus';
import { useNow } from '@/hooks/useNow';
import { useWallet } from '@/context/WalletContext';
import { formatDateTime, getDisplayPhase, nextPhaseBoundary } from '@/lib/format';
import { IS_DEPLOYED } from '@/lib/config';
import { BallotMode, Phase } from '@/types/votechain';

const BOUNDARY_LABEL: Partial<Record<Phase, string>> = {
  [Phase.Setup]: 'Voting opens in',
  [Phase.Voting]: 'Voting closes in',
  [Phase.Reveal]: 'Reveal closes in',
};

export default function ElectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const electionId = parseElectionId(id);
  const wallet = useWallet();
  const now = useNow();

  const election = useElection(electionId);
  const candidates = useCandidates(electionId);
  const voterStatus = useVoterStatus(electionId, wallet.account);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;
  if (electionId === null) return <InvalidElection />;

  if (election.isLoading) return <ElectionSkeleton />;

  if (election.error) {
    return (
      <EmptyState
        tone="error"
        icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
        title="Could not load this election"
        description={election.error}
        action={
          <Button variant="secondary" onClick={election.refetch}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!election.data) return <InvalidElection />;

  const data = election.data;
  const phase = getDisplayPhase(data, now);
  const boundary = nextPhaseBoundary(data, phase);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All elections
      </Link>

      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge phase={phase} />
          <BallotModeBadge mode={data.ballotMode} />
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {data.title}
        </h1>

        {data.description && <p className="max-w-3xl text-slate-600">{data.description}</p>}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
          {boundary !== null ? (
            <Countdown target={boundary} label={BOUNDARY_LABEL[phase]} />
          ) : (
            <span>
              {phase === Phase.Cancelled
                ? 'This election was cancelled.'
                : `Ended ${formatDateTime(data.endTime)}`}
            </span>
          )}
          <span>Opens {formatDateTime(data.startTime)}</span>
          <span>Closes {formatDateTime(data.endTime)}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              {data.ballotMode === BallotMode.Sealed
                ? 'Candidates and sealed ballot'
                : 'Candidates'}
            </h2>

            {candidates.isLoading ? (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton key={index} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            ) : candidates.error ? (
              <EmptyState
                tone="error"
                icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
                title="Could not load candidates"
                description={candidates.error}
                action={
                  <Button variant="secondary" onClick={candidates.refetch}>
                    Try again
                  </Button>
                }
              />
            ) : (candidates.data ?? []).length === 0 ? (
              <EmptyState
                icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
                title="No candidates"
                description="The administrator has not added candidates to this election."
              />
            ) : (
              <ElectionActions
                election={data}
                candidates={candidates.data ?? []}
                status={voterStatus.data}
                phase={phase}
              />
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-3 text-base font-semibold text-slate-900">Details</h2>
            <dl className="flex flex-col gap-3 text-sm">
              <Detail label="Candidates" value={data.candidateCount.toString()} />
              <Detail label="Registered voters" value={data.registeredVoterCount.toString()} />
              <Detail
                label={data.ballotMode === BallotMode.Sealed ? 'Commitments' : 'Votes cast'}
                value={
                  data.ballotMode === BallotMode.Sealed
                    ? data.totalCommits.toString()
                    : data.totalVotes.toString()
                }
              />
              {data.ballotMode === BallotMode.Sealed && (
                <Detail label="Reveal closes" value={formatDateTime(data.revealEndTime)} />
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Created by</dt>
                <dd>
                  <AddressChip address={data.creator} />
                </dd>
              </div>
            </dl>
          </Card>

          {(phase === Phase.Voting || phase === Phase.Reveal) && (
            <Card>
              <h2 className="mb-2 text-base font-semibold text-slate-900">Voting page</h2>
              <p className="mb-3 text-sm text-slate-600">
                Open the dedicated ballot page, or send its link to the voters of this election.
              </p>
              <Link
                href={`/elections/${data.id}/vote`}
                className={buttonClassName({ variant: 'secondary', fullWidth: true })}
              >
                Open voting page
              </Link>
            </Card>
          )}

          {phase === Phase.Ended && (
            <Card>
              <h2 className="mb-2 text-base font-semibold text-slate-900">Results</h2>
              <p className="mb-3 text-sm text-slate-600">
                Voting has closed. View and verify the final tally.
              </p>
              <Link
                href={`/elections/${data.id}/results`}
                className={buttonClassName({ fullWidth: true })}
              >
                View results
              </Link>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-medium text-slate-900 tabular-nums">{value}</dd>
    </div>
  );
}

function InvalidElection() {
  return (
    <EmptyState
      icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
      title="Election not found"
      description="This election does not exist or the link is invalid."
      action={
        <Link href="/" className={buttonClassName({ variant: 'secondary' })}>
          Back to elections
        </Link>
      }
    />
  );
}

function ElectionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-4 w-28" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        </Card>
        <Card>
          <Skeleton className="h-5 w-24" />
          <div className="mt-4 flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
