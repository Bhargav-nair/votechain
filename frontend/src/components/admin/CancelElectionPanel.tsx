'use client';

import { useState } from 'react';
import { Ban } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { TxStatus } from '@/components/tx/TxStatus';
import { useTransaction } from '@/hooks/useTransaction';
import type { Election } from '@/types/votechain';

/**
 * Cancellation is permanent and only possible in Setup, so the confirmation requires the
 * administrator to type the election title before the danger button unlocks.
 */
export function CancelElectionPanel({ election }: { election: Election }) {
  const tx = useTransaction();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');

  const matches = confirmation.trim() === election.title.trim();

  const close = () => {
    if (tx.isBusy) return;
    setOpen(false);
    setConfirmation('');
    tx.reset();
  };

  const cancelElection = async () => {
    if (!matches) return;
    const receipt = await tx.run((contract) => contract.cancelElection(election.id), {
      successMessage: 'Election cancelled',
    });
    if (receipt) {
      setOpen(false);
      setConfirmation('');
    }
  };

  return (
    <Card className="border-rose-200">
      <CardHeader
        title="Cancel this election"
        description="Cancellation is permanent. Voting, committing, revealing and results all become impossible, and the election shows as Cancelled everywhere."
      />

      <Button variant="danger" onClick={() => setOpen(true)} leftIcon={<Ban className="h-5 w-5" aria-hidden="true" />}>
        Cancel election
      </Button>

      <Modal
        open={open}
        onClose={close}
        title="Cancel this election?"
        description="This cannot be undone and cannot be reversed by anyone, including the Default Admin."
        locked={tx.isBusy}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={tx.isBusy}>
              Keep the election
            </Button>
            <Button
              variant="danger"
              onClick={() => void cancelElection()}
              loading={tx.isBusy}
              disabled={!matches}
            >
              Cancel election
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-slate-600">
            Type <span className="font-semibold text-slate-900">{election.title}</span> to confirm.
          </p>

          <Input
            label="Election title"
            value={confirmation}
            autoComplete="off"
            disabled={tx.isBusy}
            onChange={(event) => setConfirmation(event.target.value)}
            error={
              confirmation.length > 0 && !matches
                ? 'The title does not match exactly.'
                : undefined
            }
          />

          <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
        </div>
      </Modal>
    </Card>
  );
}
