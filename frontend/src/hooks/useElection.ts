'use client';

import { useCallback } from 'react';
import { syncChainClock } from '@/lib/clock';
import {
  getReadContract,
  isEmptyElection,
  parseElection,
  type RawElection,
} from '@/lib/web3/contract';
import { isInvalidElectionError } from '@/lib/web3/errors';
import { getReadProvider } from '@/lib/web3/provider';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { Election, ReadState } from '@/types/votechain';

/** Parses a route param into an election id, or null when it is not a non-negative integer. */
export function parseElectionId(raw: string | undefined): bigint | null {
  if (!raw || !/^\d{1,18}$/.test(raw)) return null;
  return BigInt(raw);
}

/**
 * One election. When the id does not exist, `data` is null with `isLoading` false and
 * `error` null, which the page renders as an EmptyState.
 */
export function useElection(electionId: bigint | null): ReadState<Election | null> {
  const key = electionId === null ? 'election:none' : `election:${electionId}`;

  const fetcher = useCallback(async (): Promise<Election | null> => {
    if (electionId === null || electionId <= 0n) return null;
    const contract = getReadContract();
    try {
      const [rawElection, latestBlock] = await Promise.all([
        contract.getElection(electionId) as Promise<RawElection>,
        getReadProvider()
          .getBlock('latest')
          .catch(() => null),
      ]);
      if (latestBlock) syncChainClock(Number(latestBlock.timestamp));
      const election = parseElection(rawElection);
      return isEmptyElection(election) ? null : election;
    } catch (err) {
      if (isInvalidElectionError(err)) return null;
      throw err;
    }
  }, [electionId]);

  return usePolledRead<Election | null>(key, fetcher, electionId !== null);
}
