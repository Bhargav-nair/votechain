'use client';

import { use, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, FileX2, Link2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button, buttonClassName } from '@/components/ui/Button';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { Countdown } from '@/components/ui/Countdown';
import { useToast } from '@/components/ui/Toast';
import { ElectionActions } from '@/components/elections/ElectionActions';
import { VoterGuard } from '@/components/vote/VoterGuard';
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

/** Nothing to subscribe to: the origin never changes after load. */
const subscribeNoop = () => () => {};

/**
 * The voter's own page: one election, one ballot, nothing else on screen.
 * Reached from the election page or from a link the administrator sends out.
 */
export default function VotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const electionId = parseElectionId(id);
  const wallet = useWallet();
  const now = useNow();

  const election = useElection(electionId);
  const candidates = useCandidates(electionId);
  const voterStatus = useVoterStatus(electionId, wallet.account);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;
  if (electionId === null) return <ElectionNotFound />;

  if (election.isLoading) return <VoteSkeleton />;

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

  if (!election.data) return <ElectionNotFound />;

  const data = election.data;
  const phase = getDisplayPhase(data, now);
  const boundary = nextPhaseBoundary(data, phase);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/elections/${data.id}`}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to the election
      </Link>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge phase={phase} />
          <BallotModeBadge mode={data.ballotMode} />
          <span className="text-xs font-medium text-slate-500">Election #{data.id.toString()}</span>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {data.title}
        </h1>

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
          <span>Closes {formatDateTime(data.endTime)}</span>
          {data.ballotMode === BallotMode.Sealed && (
            <span>Reveal closes {formatDateTime(data.revealEndTime)}</span>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <h2 className="mb-4 text-base font-semibold text-slate-900">Your ballot</h2>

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
              <VoterGuard electionId={data.id}>
                <ElectionActions
                  election={data}
                  candidates={candidates.data ?? []}
                  status={voterStatus.data}
                  phase={phase}
                />
              </VoterGuard>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          <VotingLinkCard electionId={data.id} />

          <Card>
            <h2 className="mb-3 text-base font-semibold text-slate-900">This election</h2>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Candidates</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {data.candidateCount.toString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Registered voters</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {data.registeredVoterCount.toString()}
                </dd>
              </div>
            </dl>
            <Link
              href={`/elections/${data.id}`}
              className={buttonClassName({
                variant: 'secondary',
                fullWidth: true,
                className: 'mt-4',
              })}
            >
              Election details
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

/**
 * The direct link to this ballot. It saves voters a click, and nothing more: the
 * contract still checks the voter list and the wallet that signs the vote.
 */
function VotingLinkCard({ electionId }: { electionId: bigint }) {
  const path = `/elections/${electionId}/vote`;
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  // The origin exists only in the browser: empty string during SSR and the first render.
  const origin = useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => '',
  );
  const href = origin.length > 0 ? `${origin}${path}` : path;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      toast.show({
        tone: 'error',
        title: 'Could not copy the link',
        description: `Your browser blocked clipboard access. Copy it by hand: ${href}`,
      });
    }
  };

  return (
    <Card>
      <h2 className="mb-2 text-base font-semibold text-slate-900">Voting link</h2>
      <p className="mb-3 text-sm text-slate-600">
        Send this link to the voters of this election. It opens this ballot directly.
      </p>
      <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-700">
        {href}
      </p>
      <Button
        variant="secondary"
        onClick={() => void copy()}
        fullWidth
        leftIcon={
          copied ? (
            <Check className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Copy className="h-5 w-5" aria-hidden="true" />
          )
        }
      >
        {copied ? 'Copied' : 'Copy link'}
      </Button>
      <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
        <Link2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          The link is convenience, not a credential: only a wallet on the approved voter list can
          cast a vote, and that check runs in the contract.
        </span>
      </p>
    </Card>
  );
}

function ElectionNotFound() {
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

function VoteSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-4 w-32" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-9 w-3/4" />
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
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
