'use client';

import Link from 'next/link';
import { ArrowRight, Users, UserSquare2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { Countdown } from '@/components/ui/Countdown';
import { formatDateTime, nextPhaseBoundary } from '@/lib/format';
import { Phase, type Election } from '@/types/votechain';

const COUNTDOWN_LABEL: Partial<Record<Phase, string>> = {
  [Phase.Setup]: 'Opens in',
  [Phase.Voting]: 'Closes in',
  [Phase.Reveal]: 'Reveal ends in',
};

export function ElectionCard({ election, phase }: { election: Election; phase: Phase }) {
  const boundary = nextPhaseBoundary(election, phase);

  return (
    <Card padded={false} className="flex h-full flex-col transition-shadow hover:shadow-md">
      <Link
        href={`/elections/${election.id}`}
        className="flex flex-1 flex-col rounded-xl p-6 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 text-base font-semibold text-slate-900">{election.title}</h3>
          <PhaseBadge phase={phase} className="shrink-0" />
        </div>

        <p className="mt-2 line-clamp-2 min-h-10 text-sm text-slate-600">
          {election.description || 'No description provided.'}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <BallotModeBadge mode={election.ballotMode} />
          <span className="inline-flex items-center gap-1 text-xs text-slate-600">
            <UserSquare2 className="h-4 w-4" aria-hidden="true" />
            {election.candidateCount.toString()} candidates
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-600">
            <Users className="h-4 w-4" aria-hidden="true" />
            {election.registeredVoterCount.toString()} voters
          </span>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          {boundary !== null ? (
            <Countdown target={boundary} label={COUNTDOWN_LABEL[phase]} />
          ) : phase === Phase.Ended ? (
            <span className="text-sm text-slate-600">Ended {formatDateTime(election.endTime)}</span>
          ) : (
            <span className="text-sm text-slate-600">Cancelled</span>
          )}

          <span className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600">
            {phase === Phase.Ended ? 'Results' : 'View'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
      </Link>
    </Card>
  );
}
