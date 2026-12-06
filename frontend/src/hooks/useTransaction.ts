'use client';

import { useCallback, useRef, useState } from 'react';
import type { ContractTransactionReceipt, ContractTransactionResponse } from 'ethers';
import { getWriteContract, type VoteChainContract } from '@/lib/web3/contract';
import { decodeError } from '@/lib/web3/errors';
import { useWallet } from '@/context/WalletContext';
import { useRefresh } from '@/context/RefreshContext';
import { useToast } from '@/components/ui/Toast';
import { CHAIN_NAME } from '@/lib/config';
import type { TxState } from '@/types/votechain';

export interface TransactionController {
  state: TxState;
  hash: string | null;
  error: string | null;
  isBusy: boolean;
  run: (
    fn: (contract: VoteChainContract) => Promise<ContractTransactionResponse>,
    options?: { successMessage?: string },
  ) => Promise<ContractTransactionReceipt | null>;
  reset: () => void;
}

export function useTransaction(): TransactionController {
  const { getSigner, isConnected, isCorrectNetwork } = useWallet();
  const { bump } = useRefresh();
  const toast = useToast();
  const [state, setState] = useState<TxState>('idle');
  const [hash, setHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const reset = useCallback(() => {
    setState('idle');
    setHash(null);
    setError(null);
  }, []);

  const run = useCallback<TransactionController['run']>(
    async (fn, options) => {
      if (busy.current) return null;
      busy.current = true;
      setError(null);
      setHash(null);

      try {
        if (!isConnected) throw new Error('Connect your wallet first.');
        if (!isCorrectNetwork) throw new Error(`Switch your wallet to ${CHAIN_NAME} first.`);

        setState('signing');
        const signer = await getSigner();
        const contract = getWriteContract(signer);
        const response = await fn(contract);

        setHash(response.hash);
        setState('pending');

        const receipt = await response.wait(1);
        if (!receipt || receipt.status !== 1) {
          throw new Error('The transaction was mined but reverted.');
        }

        setState('confirmed');
        bump();
        toast.show({
          tone: 'success',
          title: options?.successMessage ?? 'Transaction confirmed',
        });
        return receipt;
      } catch (err) {
        const message = decodeError(err);
        setError(message);
        setState('failed');
        toast.show({
          tone: 'error',
          title: 'Transaction failed',
          description: message,
        });
        return null;
      } finally {
        busy.current = false;
      }
    },
    [bump, getSigner, isConnected, isCorrectNetwork, toast],
  );

  return {
    state,
    hash,
    error,
    isBusy: state === 'signing' || state === 'pending',
    run,
    reset,
  };
}
