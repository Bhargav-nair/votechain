'use client';

import { useCallback } from 'react';
import {
  getReadContract,
  isEmptyElection,
  parseElection,
  type RawElection,
} from '@/lib/web3/contract';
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
    if (electionId === null) return null;
    const contract = getReadContract();
    try {
      const election = parseElection((await contract.getElection(electionId)) as RawElection);
      return isEmptyElection(election) ? null : election;
    } catch {
      // The contract reverts with InvalidElection for unknown ids. Treat as not found.
      return null;
    }
  }, [electionId]);

  return usePolledRead<Election | null>(key, fetcher, electionId !== null);
}
