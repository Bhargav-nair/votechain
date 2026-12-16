'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, FileX2, Lock, ServerCrash, ShieldAlert } from 'lucide-react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { CancelElectionPanel } from '@/components/admin/CancelElectionPanel';
import { CandidatesPanel } from '@/components/admin/CandidatesPanel';
import { SchedulePanel } from '@/components/admin/SchedulePanel';
import { VoterRollPanel } from '@/components/admin/VoterRollPanel';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { Button, buttonClassName } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCandidates } from '@/hooks/useCandidates';
import { parseElectionId, useElection } from '@/hooks/useElection';
import { useNow } from '@/hooks/useNow';
import { useRegisteredVoters } from '@/hooks/useRegisteredVoters';
import { useWallet } from '@/context/WalletContext';
import { formatDateTime, getDisplayPhase, phaseLabel } from '@/lib/format';
import { MAX_CANDIDATES } from '@/lib/config';
import { Phase } from '@/types/votechain';

export default function AdminElectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const electionId = parseElectionId(id);

  return (
    <AdminGuard>
      <AdminElectionDetail electionId={electionId} />
    </AdminGuard>
  );
}

function AdminElectionDetail({ electionId }: { electionId: bigint | null }) {
  const wallet = useWallet();
  const now = useNow();
  const election = useElection(electionId);
  const candidates = useCandidates(electionId);
  const voters = useRegisteredVoters(electionId);

  if (electionId === null) {
    return (
      <EmptyState
        icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
        title="Election not found"
        description="That election id is not a valid number."
        action={
          <Link href="/admin" className={buttonClassName({ variant: 'secondary' })}>
            Back to the dashboard
          </Link>
        }
      />
    );
  }

  if (election.isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }

  if (election.error) {
    return (
      <EmptyState
        tone="error"
        icon={<ServerCrash className="h-6 w-6" aria-hidden="true" />}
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

  if (!election.data) {
    return (
      <EmptyState
        icon={<FileX2 className="h-6 w-6" aria-hidden="true" />}
        title="Election not found"
        description="This election does not exist on the connected contract."
        action={
          <Link href="/admin" className={buttonClassName({ variant: 'secondary' })}>
            Back to the dashboard
          </Link>
        }
      />
    );
  }

  const data = election.data;
  const isCreator =
    wallet.account !== null && data.creator.toLowerCase() === wallet.account.toLowerCase();
  const canManage = wallet.isDefaultAdmin || (isCreator && wallet.isAdmin);

  if (!canManage) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
        title="Access restricted"
        description={`Only a Default Admin, or the wallet that created election #${data.id.toString()} while it holds ELECTION_ADMIN_ROLE, can manage it.`}
        action={
          <Link href="/admin" className={buttonClassName({ variant: 'secondary' })}>
            Back to the dashboard
          </Link>
        }
      />
    );
  }

  const phase = getDisplayPhase(data, now);
  const editable = phase === Phase.Setup;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All elections
      </Link>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge phase={phase} />
          <BallotModeBadge mode={data.ballotMode} />
          <span className="text-sm text-slate-500">#{data.id.toString()}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {data.title}
        </h1>
      </header>

      <Card>
        <CardHeader
          title="Overview"
          description={`Currently ${phaseLabel(phase).toLowerCase()}.`}
          action={
            <Link
              href={`/elections/${data.id}`}
              className={buttonClassName({ variant: 'secondary', size: 'sm' })}
            >
              Public page
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Voting opens" value={formatDateTime(data.startTime)} />
          <Detail label="Voting closes" value={formatDateTime(data.endTime)} />
          {data.ballotMode === 1 && (
            <Detail label="Reveal closes" value={formatDateTime(data.revealEndTime)} />
          )}
          <Detail
            label="Candidates"
            value={`${data.candidateCount.toString()} / ${MAX_CANDIDATES}`}
          />
          <Detail label="Registered voters" value={data.registeredVoterCount.toString()} />
          <Detail
            label={data.ballotMode === 1 ? 'Commitments' : 'Votes cast'}
            value={
              data.ballotMode === 1 ? data.totalCommits.toString() : data.totalVotes.toString()
            }
          />
        </dl>

        {data.description && (
          <p className="mt-4 text-sm whitespace-pre-wrap text-slate-600">{data.description}</p>
        )}
      </Card>

      {!editable ? (
        <Card className="border-amber-200 bg-amber-50/60">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-amber-900">
                Election rules are locked once voting starts
              </h2>
              <p className="mt-1 text-sm text-amber-900">
                This election is {phaseLabel(phase).toLowerCase()}, so the candidate list, the voter
                roll and the schedule can no longer change. The contract rejects every management
                call with WrongPhase.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {data.candidateCount < 2n && (
            <Card className="border-amber-200 bg-amber-50/60">
              <div className="flex items-start gap-3">
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <p className="text-sm text-amber-900">
                  This election has {data.candidateCount.toString()} candidate
                  {data.candidateCount === 1n ? '' : 's'}. Voting reverts with ElectionNotReady
                  until at least 2 are registered.
                </p>
              </div>
            </Card>
          )}

          <CandidatesPanel electionId={data.id} candidates={candidates.data ?? []} />

          <VoterRollPanel
            electionId={data.id}
            voters={voters.data ?? []}
            votersLoading={voters.isLoading}
          />

          <SchedulePanel election={data} />

          <CancelElectionPanel election={data} />
        </>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums">{value}</dd>
    </div>
  );
}
