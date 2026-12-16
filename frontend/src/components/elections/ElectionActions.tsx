'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { buttonClassName, Button } from '@/components/ui/Button';
import { CandidateOption } from '@/components/elections/CandidateOption';
import { VotePanel } from '@/components/elections/VotePanel';
import { SealedVotePanel } from '@/components/elections/SealedVotePanel';
import { RevealPanel } from '@/components/elections/RevealPanel';
import { VoterStatusPanel, resolveEligibility } from '@/components/elections/VoterStatusPanel';
import { NoMetaMaskNotice } from '@/components/layout/NoMetaMaskNotice';
import { useWallet } from '@/context/WalletContext';
import { useToast } from '@/components/ui/Toast';
import {
  BallotMode,
  Phase,
  type Candidate,
  type Election,
  type VoterStatus,
} from '@/types/votechain';

export function ElectionActions({
  election,
  candidates,
  status,
  phase,
}: {
  election: Election;
  candidates: Candidate[];
  status: VoterStatus | null;
  phase: Phase;
}) {
  const wallet = useWallet();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<bigint | null>(null);

  const eligibility = resolveEligibility({
    isConnected: wallet.isConnected,
    isCorrectNetwork: wallet.isCorrectNetwork,
    status,
    ballotMode: election.ballotMode,
  });

  const sealed = election.ballotMode === BallotMode.Sealed;
  const hasEnoughCandidates = candidates.length >= 2;
  const canSelect =
    phase === Phase.Voting &&
    hasEnoughCandidates &&
    eligibility === 'eligible' &&
    wallet.isConnected &&
    wallet.isCorrectNetwork;
  const showLiveCounts = !sealed && phase !== Phase.Setup;
  const radioName = `election-${election.id}-candidate`;

  const connect = async () => {
    try {
      await wallet.connect();
    } catch (err) {
      toast.show({
        tone: 'error',
        title: 'Could not connect',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {!wallet.hasMetaMask &&
      !wallet.isInitialising &&
      phase !== Phase.Ended &&
      phase !== Phase.Cancelled ? (
        <NoMetaMaskNotice compact />
      ) : (
        <VoterStatusPanel
          election={election}
          status={status}
          isConnected={wallet.isConnected}
          isCorrectNetwork={wallet.isCorrectNetwork}
          phase={phase}
        />
      )}

      <fieldset className="flex flex-col gap-3" disabled={!canSelect}>
        <legend className="sr-only">Select a candidate</legend>
        {candidates.map((candidate) => (
          <CandidateOption
            key={candidate.id.toString()}
            candidate={candidate}
            name={radioName}
            selected={selectedId === candidate.id}
            disabled={!canSelect}
            onSelect={setSelectedId}
            showCount={showLiveCounts}
          />
        ))}
      </fieldset>

      {phase === Phase.Setup && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Voting has not opened yet.
        </p>
      )}

      {phase === Phase.Voting && !hasEnoughCandidates && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          This election has fewer than 2 candidates, so voting cannot take place.
        </p>
      )}

      {eligibility === 'disconnected' && phase === Phase.Voting && wallet.hasMetaMask && (
        <Button onClick={() => void connect()} loading={wallet.isConnecting} fullWidth>
          Connect wallet to vote
        </Button>
      )}

      {canSelect && !sealed && (
        <VotePanel
          key={`${wallet.account ?? 'none'}:${election.id}`}
          election={election}
          candidates={candidates}
          selectedId={selectedId}
          disabled={!canSelect}
        />
      )}

      {canSelect && sealed && (
        <SealedVotePanel
          key={`${wallet.account ?? 'none'}:${election.id}`}
          election={election}
          candidates={candidates}
          selectedId={selectedId}
          disabled={!canSelect}
        />
      )}

      {sealed &&
        phase === Phase.Reveal &&
        wallet.account &&
        (eligibility === 'committed' || eligibility === 'revealed') && (
          <RevealPanel
            election={election}
            candidates={candidates}
            account={wallet.account}
            alreadyRevealed={eligibility === 'revealed'}
          />
        )}

      {sealed && phase === Phase.Reveal && eligibility === 'eligible' && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Voting has closed. This wallet did not commit a sealed vote.
        </p>
      )}

      {sealed &&
        phase === Phase.Reveal &&
        (eligibility === 'disconnected' || eligibility === 'notRegistered') && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
            Voting has closed. Sealed ballots are being revealed until the reveal deadline; only a
            voter who committed can reveal.
          </p>
        )}

      {phase === Phase.Ended && (
        <Link
          href={`/elections/${election.id}/results`}
          className={buttonClassName({
            variant: 'secondary',
            fullWidth: true,
          })}
        >
          <BarChart3 className="h-5 w-5" aria-hidden="true" />
          View results
        </Link>
      )}

      {phase === Phase.Cancelled && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          This election was cancelled. No result can be declared.
        </p>
      )}
    </div>
  );
}
