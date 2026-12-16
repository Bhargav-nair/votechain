'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { TxStatus } from '@/components/tx/TxStatus';
import { VoterImportField } from '@/components/admin/VoterImportField';
import { VoterRollList } from '@/components/admin/VoterRollList';
import { planVoterBatches } from '@/components/admin/electionDraft';
import { useToast } from '@/components/ui/Toast';
import { useWallet } from '@/context/WalletContext';
import { useRefresh } from '@/context/RefreshContext';
import { getWriteContract } from '@/lib/web3/contract';
import { decodeError } from '@/lib/web3/errors';
import { parseVoterInput } from '@/lib/voterImport';
import { CHAIN_NAME, MAX_VOTERS_PER_BATCH } from '@/lib/config';
import type { TxState } from '@/types/votechain';

/**
 * Registers approved wallets in Setup. More than MAX_VOTERS_PER_BATCH addresses are split into
 * sequential transactions, because the contract rejects a larger single batch with LimitExceeded.
 */
export function VoterRollPanel({
  electionId,
  voters,
  votersLoading,
}: {
  electionId: bigint;
  voters: string[];
  votersLoading: boolean;
}) {
  const wallet = useWallet();
  const toast = useToast();
  const { bump } = useRefresh();

  const [text, setText] = useState('');
  const [state, setState] = useState<TxState>('idle');
  const [hash, setHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [batch, setBatch] = useState<{ index: number; total: number } | null>(null);

  const parsed = useMemo(() => parseVoterInput(text), [text]);
  const batches = planVoterBatches(parsed.valid);
  const busy = state === 'signing' || state === 'pending';

  const register = async () => {
    if (batches.length === 0) return;

    if (!wallet.isConnected) {
      toast.show({ tone: 'error', title: 'Connect your wallet first' });
      return;
    }
    if (!wallet.isCorrectNetwork) {
      toast.show({ tone: 'error', title: `Switch your wallet to ${CHAIN_NAME} first` });
      return;
    }

    setError(null);
    setHash(null);

    let completed = 0;

    try {
      const signer = await wallet.getSigner();
      const contract = getWriteContract(signer);

      for (let index = 0; index < batches.length; index += 1) {
        const votersInBatch = batches[index];
        if (!votersInBatch) continue;

        setBatch({ index: index + 1, total: batches.length });
        setState('signing');

        const response = await contract.registerVoters(electionId, votersInBatch);
        setHash(response.hash);
        setState('pending');

        const receipt = await response.wait(1);
        if (!receipt || receipt.status !== 1) {
          throw new Error('The transaction was mined but reverted.');
        }

        completed += 1;
      }

      setState('confirmed');
      bump();
      setText('');
      toast.show({
        tone: 'success',
        title: 'Voter roll updated',
        description: `${parsed.valid.length} address${parsed.valid.length === 1 ? '' : 'es'} submitted in ${batches.length} transaction${batches.length === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      setState('failed');
      const reason = decodeError(err);
      if (completed > 0) {
        const remaining = batches.slice(completed).flat();
        setText(remaining.join('\n'));
        setError(
          `${completed} of ${batches.length} batch${batches.length === 1 ? '' : 'es'} were confirmed on-chain before this failed. The remaining ${remaining.length} address${remaining.length === 1 ? '' : 'es'} stay in the box so you can retry. ${reason}`,
        );
      } else {
        setError(reason);
      }
      bump();
    } finally {
      setBatch(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Voter roll"
        description={`${voters.length} address${voters.length === 1 ? '' : 'es'} registered. Identity is verified off-chain; only the approved wallets are stored here.`}
      />

      <div className="flex flex-col gap-4">
        <VoterImportField value={text} onChange={setText} existing={voters} disabled={busy} />

        {parsed.valid.length > 0 && voters.length + parsed.valid.length < 2 && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Register at least two wallets so more than one person can take part.</span>
          </p>
        )}

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => void register()}
              loading={busy}
              disabled={batches.length === 0}
              leftIcon={<UserPlus className="h-5 w-5" aria-hidden="true" />}
            >
              Register{' '}
              {parsed.valid.length > 0
                ? `${parsed.valid.length} voter${parsed.valid.length === 1 ? '' : 's'}`
                : 'voters'}
            </Button>
            {batch && (
              <span className="text-sm text-slate-600">
                Batch {batch.index} of {batch.total} (up to {MAX_VOTERS_PER_BATCH} addresses each)
              </span>
            )}
          </div>

          <TxStatus state={state} hash={hash} error={error} />
        </div>

        <div className="border-t border-slate-200 pt-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Registered voters</h3>
          <VoterRollList electionId={electionId} voters={voters} isLoading={votersLoading} />
        </div>
      </div>
    </Card>
  );
}
