'use client';

import { useRef, useState } from 'react';
import { AlertTriangle, KeyRound, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TxStatus } from '@/components/tx/TxStatus';
import { useToast } from '@/components/ui/Toast';
import { useTransaction } from '@/hooks/useTransaction';
import {
  computeCommitment,
  loadReceipt,
  parseReceiptFile,
  type VoteReceipt,
} from '@/lib/web3/commitment';
import { CHAIN_ID, CONTRACT_ADDRESS } from '@/lib/config';
import type { Candidate, Election } from '@/types/votechain';

export function RevealPanel({
  election,
  candidates,
  account,
  alreadyRevealed,
}: {
  election: Election;
  candidates: Candidate[];
  account: string;
  alreadyRevealed: boolean;
}) {
  const key = `${account}:${election.id}`;
  return (
    <RevealPanelState
      key={key}
      election={election}
      candidates={candidates}
      account={account}
      alreadyRevealed={alreadyRevealed}
    />
  );
}

function RevealPanelState({
  election,
  candidates,
  account,
  alreadyRevealed,
}: {
  election: Election;
  candidates: Candidate[];
  account: string;
  alreadyRevealed: boolean;
}) {
  const toast = useToast();
  const tx = useTransaction();
  const [receipt, setReceipt] = useState<VoteReceipt | null>(() =>
    CONTRACT_ADDRESS ? loadReceipt(CHAIN_ID, CONTRACT_ADDRESS, account, election.id) : null,
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const candidateName = receipt
    ? (candidates.find((candidate) => candidate.id.toString() === receipt.candidateId)?.name ??
      `Candidate #${receipt.candidateId}`)
    : null;

  const validate = (value: VoteReceipt): string | null => {
    if (value.voter.toLowerCase() !== account.toLowerCase()) {
      return 'This receipt belongs to a different wallet.';
    }
    if (value.electionId !== election.id.toString()) {
      return 'This receipt is for a different election.';
    }
    if (value.chainId !== CHAIN_ID) {
      return 'This receipt is for a different network.';
    }
    if (CONTRACT_ADDRESS && value.contract.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) {
      return 'This receipt is for a different VoteChain contract.';
    }

    const recomputed = computeCommitment(
      value.electionId,
      value.candidateId,
      value.salt,
      value.voter,
    );

    if (recomputed.toLowerCase() !== value.commitment.toLowerCase()) {
      return 'The receipt commitment does not match its contents.';
    }

    return null;
  };

  const upload = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;

    try {
      const parsed = await parseReceiptFile(file);
      const problem = validate(parsed);
      if (problem) {
        setFileError(problem);
        return;
      }
      setReceipt(parsed);
      toast.show({ tone: 'success', title: 'Receipt loaded' });
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'The receipt could not be read.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const reveal = async () => {
    if (!receipt) return;
    const problem = validate(receipt);
    if (problem) {
      setFileError(problem);
      return;
    }

    await tx.run(
      (contract) =>
        contract.revealVote(BigInt(receipt.electionId), BigInt(receipt.candidateId), receipt.salt),
      { successMessage: 'Your vote was revealed and counted' },
    );
  };

  if (alreadyRevealed) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        Your sealed vote has been revealed and counted.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Unrevealed votes are not counted. Reveal before the reveal window closes.</span>
      </div>

      {receipt ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Revealing your vote for
          </p>
          <p className="mt-1 text-lg font-semibold text-slate-900">{candidateName}</p>
          <Button
            className="mt-4"
            onClick={() => void reveal()}
            loading={tx.isBusy}
            leftIcon={<KeyRound className="h-5 w-5" aria-hidden="true" />}
            fullWidth
          >
            Reveal vote
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
          No receipt was found in this browser. Upload the JSON receipt downloaded when you
          committed.
        </div>
      )}

      <div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          id="reveal-receipt-upload"
          onChange={(event) => void upload(event.target.files?.[0])}
        />
        <Button
          variant="secondary"
          onClick={() => fileRef.current?.click()}
          leftIcon={<Upload className="h-5 w-5" aria-hidden="true" />}
        >
          {receipt ? 'Use a different receipt' : 'Upload receipt'}
        </Button>
        {fileError && (
          <p role="alert" className="mt-2 text-sm text-rose-600">
            {fileError}
          </p>
        )}
      </div>

      <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
    </div>
  );
}
