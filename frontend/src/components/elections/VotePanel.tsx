'use client';

import { useState } from 'react';
import { ShieldCheck, Vote } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TxStatus } from '@/components/tx/TxStatus';
import { useTransaction } from '@/hooks/useTransaction';
import type { Candidate, Election } from '@/types/votechain';

export function VotePanel({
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
  const [open, setOpen] = useState(false);
  const tx = useTransaction();
  const selected = candidates.find((candidate) => candidate.id === selectedId) ?? null;

  const submit = async () => {
    if (selectedId === null) return;

    const receipt = await tx.run((contract) => contract.vote(election.id, selectedId), {
      successMessage: 'Your vote was recorded on-chain',
    });

    if (receipt) setOpen(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <Button
        onClick={() => {
          tx.reset();
          setOpen(true);
        }}
        disabled={disabled || selectedId === null}
        leftIcon={<Vote className="h-5 w-5" aria-hidden="true" />}
        fullWidth
      >
        {selectedId === null ? 'Select a candidate to vote' : 'Cast vote'}
      </Button>

      <p className="text-xs text-slate-500">
        Open ballot: your choice is recorded publicly and cannot be changed.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={tx.isBusy}
        title="Confirm your vote"
        description="Your vote cannot be changed once it is on-chain."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={tx.isBusy}>
              Cancel
            </Button>
            <Button
              onClick={() => void submit()}
              loading={tx.isBusy}
              leftIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            >
              Confirm and sign
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              You are voting for
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {selected?.name ?? 'No candidate selected'}
            </p>
            {selected?.info && <p className="mt-0.5 text-sm text-slate-600">{selected.info}</p>}
          </div>
          <p className="text-sm text-slate-600">
            Your wallet will ask you to sign one transaction for{' '}
            <span className="font-medium">{election.title}</span>.
          </p>
          <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
        </div>
      </Modal>
    </div>
  );
}
