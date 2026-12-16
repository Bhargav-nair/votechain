'use client';

import { useMemo, useState } from 'react';
import { Search, UserMinus } from 'lucide-react';
import { AddressChip } from '@/components/ui/AddressChip';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { TxStatus } from '@/components/tx/TxStatus';
import { useTransaction } from '@/hooks/useTransaction';

/**
 * The current voter roll with a search box and a confirmed remove action per address.
 * Addresses come from useRegisteredVoters, so removals disappear on the next refresh.
 */
export function VoterRollList({
  electionId,
  voters,
  isLoading,
}: {
  electionId: bigint;
  voters: string[];
  isLoading: boolean;
}) {
  const tx = useTransaction();
  const [query, setQuery] = useState('');
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return voters;
    return voters.filter((voter) => voter.toLowerCase().includes(needle));
  }, [query, voters]);

  const confirmRemoval = async () => {
    if (!pendingRemoval) return;
    const receipt = await tx.run((contract) => contract.removeVoter(electionId, pendingRemoval), {
      successMessage: 'Voter removed from the roll',
    });
    if (receipt) setPendingRemoval(null);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Input
        label="Search the roll"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="0x… or part of an address"
        hint={`${voters.length} registered · showing ${filtered.length}`}
      />

      {voters.length === 0 ? (
        <EmptyState
          icon={<UserMinus className="h-6 w-6" aria-hidden="true" />}
          title="The roll is empty"
          description="Nobody can vote until at least one address is registered."
        />
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">
          No address on the roll matches “{query.trim()}”.
        </p>
      ) : (
        <ul className="flex max-h-96 flex-col gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
          {filtered.map((voter) => (
            <li key={voter} className="flex items-center justify-between gap-2">
              <AddressChip address={voter} />
              <Button
                variant="ghost"
                size="sm"
                disabled={tx.isBusy}
                onClick={() => setPendingRemoval(voter)}
                aria-label={`Remove ${voter} from the voter roll`}
              >
                <UserMinus className="h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />

      <Modal
        open={pendingRemoval !== null}
        onClose={() => setPendingRemoval(null)}
        title="Remove this voter?"
        description="The address loses its right to vote in this election. This is a transaction and stays in the audit trail."
        locked={tx.isBusy}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPendingRemoval(null)}
              disabled={tx.isBusy}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmRemoval()} loading={tx.isBusy}>
              Remove voter
            </Button>
          </>
        }
      >
        {pendingRemoval && (
          <div className="flex flex-col gap-3">
            <AddressChip address={pendingRemoval} full />
            <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
          </div>
        )}
      </Modal>

      <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
        <Search className="h-3.5 w-3.5" aria-hidden="true" />
        Removal is only possible while the election is in Setup.
      </p>
    </div>
  );
}
