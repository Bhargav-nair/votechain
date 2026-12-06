'use client';

import { useState } from 'react';
import { Download, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TxStatus } from '@/components/tx/TxStatus';
import { useToast } from '@/components/ui/Toast';
import { useTransaction } from '@/hooks/useTransaction';
import { useWallet } from '@/context/WalletContext';
import {
  computeCommitment,
  downloadReceipt,
  generateSalt,
  saveReceipt,
  type VoteReceipt,
} from '@/lib/web3/commitment';
import { CHAIN_ID, CONTRACT_ADDRESS } from '@/lib/config';
import type { Candidate, Election } from '@/types/votechain';

export function SealedVotePanel({
  election,
  candidates,
  selectedId,
  disabled,
}: {
  election: Election;
  candidates: Candidate[];
  selectedId: bigint | null;
  disabled: boolean;
}) {
  const { account } = useWallet();
  const toast = useToast();
  const tx = useTransaction();
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState<VoteReceipt | null>(null);
  const selected = candidates.find((candidate) => candidate.id === selectedId) ?? null;

  const submit = async () => {
    if (selectedId === null || !account || !CONTRACT_ADDRESS) return;

    let prepared: VoteReceipt;

    try {
      const salt = generateSalt();
      const commitment = computeCommitment(election.id, selectedId, salt, account);
      prepared = {
        electionId: election.id.toString(),
        candidateId: selectedId.toString(),
        salt,
        voter: account,
        commitment,
        chainId: CHAIN_ID,
        contract: CONTRACT_ADDRESS,
      };

      // Must happen before sending. A closed tab must not destroy the reveal secret.
      saveReceipt(prepared);
    } catch (err) {
      toast.show({
        tone: 'error',
        title: 'Could not prepare the sealed vote',
        description: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    const confirmed = await tx.run(
      (contract) => contract.commitVote(election.id, prepared.commitment),
      { successMessage: 'Your sealed vote was committed' },
    );

    if (confirmed) {
      setReceipt(prepared);
      downloadReceipt(prepared);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Button
        onClick={() => {
          tx.reset();
          setReceipt(null);
          setOpen(true);
        }}
        disabled={disabled || selectedId === null}
        leftIcon={<LockKeyhole className="h-5 w-5" aria-hidden="true" />}
        fullWidth
      >
        {selectedId === null ? 'Select a candidate to commit' : 'Commit sealed vote'}
      </Button>

      <p className="text-xs text-slate-500">
        Your choice remains hidden until reveal. Keep the receipt safe.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={tx.isBusy}
        title={receipt ? 'Sealed vote committed' : 'Commit your sealed vote'}
        description={
          receipt
            ? 'Save the receipt. You need it to reveal and have your vote counted.'
            : 'Your commitment cannot be replaced after it is recorded.'
        }
        footer={
          receipt ? (
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Done
              </Button>
              <Button
                onClick={() => downloadReceipt(receipt)}
                leftIcon={<Download className="h-5 w-5" aria-hidden="true" />}
              >
                Download receipt
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={tx.isBusy}>
                Cancel
              </Button>
              <Button
                onClick={() => void submit()}
                loading={tx.isBusy}
                leftIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              >
                Commit and sign
              </Button>
            </>
          )
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              Sealed choice
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {selected?.name ?? 'No candidate selected'}
            </p>
            {selected?.info && <p className="mt-0.5 text-sm text-slate-600">{selected.info}</p>}
          </div>

          {!receipt && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              The receipt downloads automatically after confirmation. You must reveal during the
              reveal phase. Unrevealed votes are not counted.
            </div>
          )}

          {receipt && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
              The receipt was downloaded and saved in this browser.
            </div>
          )}

          <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
        </div>
      </Modal>
    </div>
  );
}
