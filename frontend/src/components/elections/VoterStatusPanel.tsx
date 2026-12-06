'use client';

import type { ReactNode } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleSlash,
  LockKeyhole,
  PlugZap,
  UserCheck,
  Vote,
} from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { BallotMode, Phase, type Election, type VoterStatus } from '@/types/votechain';

export type EligibilityKey =
  | 'disconnected'
  | 'wrongNetwork'
  | 'notRegistered'
  | 'eligible'
  | 'committed'
  | 'voted'
  | 'revealed';

export function resolveEligibility({
  isConnected,
  isCorrectNetwork,
  status,
  ballotMode,
}: {
  isConnected: boolean;
  isCorrectNetwork: boolean;
  status: VoterStatus | null;
  ballotMode: BallotMode;
}): EligibilityKey {
  if (!isConnected) return 'disconnected';
  if (!isCorrectNetwork) return 'wrongNetwork';
  if (!status?.registered) return 'notRegistered';
  if (status.revealed) return 'revealed';
  if (status.voted) return ballotMode === BallotMode.Sealed ? 'committed' : 'voted';
  return 'eligible';
}

const PRESENTATION: Record<
  EligibilityKey,
  { tone: BadgeTone; label: string; icon: ReactNode; description: string }
> = {
  disconnected: {
    tone: 'slate',
    label: 'Not connected',
    icon: <PlugZap className="h-5 w-5" aria-hidden="true" />,
    description: 'Connect your wallet to check whether you are eligible.',
  },
  wrongNetwork: {
    tone: 'amber',
    label: 'Wrong network',
    icon: <CircleAlert className="h-5 w-5" aria-hidden="true" />,
    description: 'Switch your wallet to the correct network to vote.',
  },
  notRegistered: {
    tone: 'rose',
    label: 'Not registered',
    icon: <CircleSlash className="h-5 w-5" aria-hidden="true" />,
    description: 'This wallet is not on the approved voter list for this election.',
  },
  eligible: {
    tone: 'emerald',
    label: 'Eligible',
    icon: <UserCheck className="h-5 w-5" aria-hidden="true" />,
    description: 'You are registered and have not voted. Select a candidate below.',
  },
  committed: {
    tone: 'indigo',
    label: 'Committed',
    icon: <LockKeyhole className="h-5 w-5" aria-hidden="true" />,
    description: 'Your sealed vote is recorded. Reveal it later so it is counted.',
  },
  voted: {
    tone: 'emerald',
    label: 'Voted',
    icon: <Vote className="h-5 w-5" aria-hidden="true" />,
    description: 'Your vote has been recorded on-chain.',
  },
  revealed: {
    tone: 'emerald',
    label: 'Revealed',
    icon: <CircleCheck className="h-5 w-5" aria-hidden="true" />,
    description: 'Your sealed vote has been revealed and counted.',
  },
};

export function VoterStatusPanel({
  election,
  status,
  isConnected,
  isCorrectNetwork,
  phase,
}: {
  election: Election;
  status: VoterStatus | null;
  isConnected: boolean;
  isCorrectNetwork: boolean;
  phase: Phase;
}) {
  const key = resolveEligibility({
    isConnected,
    isCorrectNetwork,
    status,
    ballotMode: election.ballotMode,
  });
  const presentation = PRESENTATION[key];

  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <span className="mt-0.5 text-slate-600">{presentation.icon}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-900">Your status</span>
          <Badge tone={presentation.tone}>{presentation.label}</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-600">{presentation.description}</p>
        {key === 'committed' && phase === Phase.Voting && (
          <p className="mt-1 text-xs text-slate-500">Reveal opens when voting closes.</p>
        )}
      </div>
    </div>
  );
}
