'use client';

import { useCallback } from 'react';
import { DEPLOY_BLOCK } from '@/lib/config';
import { asAddress, fetchContractLogs } from '@/lib/web3/events';
import { getReadProvider } from '@/lib/web3/provider';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { ReadState } from '@/types/votechain';

const VOTER_ROLL_EVENTS = ['VoterRegistered', 'VoterRemoved'] as const;

/**
 * The current voter roll of one election, rebuilt from the event log: every VoterRegistered
 * adds an address and every later VoterRemoved takes it away again. Addresses are returned in
 * the order they were first registered.
 *
 * Reads the events rather than storage, because the contract keeps its roll private and only
 * exposes isVoterRegistered for a single address.
 */
export function useRegisteredVoters(electionId: bigint | null): ReadState<string[]> {
  const key = electionId === null ? 'voters:none' : `voters:${electionId}`;

  const fetcher = useCallback(async (): Promise<string[]> => {
    if (electionId === null) return [];

    const latestBlock = await getReadProvider().getBlockNumber();
    if (latestBlock < DEPLOY_BLOCK) return [];

    const logs = await fetchContractLogs({
      fromBlock: DEPLOY_BLOCK,
      toBlock: latestBlock,
      electionId,
      types: VOTER_ROLL_EVENTS,
    });

    const roll = new Map<string, string>();

    for (const log of logs
      .slice()
      .sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex)) {
      const voter = asAddress(log.args.voter);
      if (!voter) continue;

      const identity = voter.toLowerCase();
      if (log.type === 'VoterRegistered') {
        if (!roll.has(identity)) roll.set(identity, voter);
      } else if (log.type === 'VoterRemoved') {
        roll.delete(identity);
      }
    }

    return [...roll.values()];
  }, [electionId]);

  return usePolledRead<string[]>(key, fetcher, electionId !== null);
}
