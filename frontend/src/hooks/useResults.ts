'use client';

import { useCallback } from 'react';
import { getReadContract } from '@/lib/web3/contract';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { ReadState, Results } from '@/types/votechain';

/**
 * Final tally. Only enable once the election has ended: the contract reverts with
 * ResultsNotAvailable beforehand.
 */
export function useResults(electionId: bigint | null, enabled: boolean): ReadState<Results> {
  const active = enabled && electionId !== null;
  const key = electionId === null ? 'results:none' : `results:${electionId}`;

  const fetcher = useCallback(async (): Promise<Results> => {
    if (electionId === null) return { candidateIds: [], voteCounts: [], winnerIds: [] };
    const contract = getReadContract();
    const result = (await contract.getResults(electionId)) as [bigint[], bigint[], bigint[]];
    return {
      candidateIds: Array.from(result[0], (value) => BigInt(value)),
      voteCounts: Array.from(result[1], (value) => BigInt(value)),
      winnerIds: Array.from(result[2], (value) => BigInt(value)),
    };
  }, [electionId]);

  return usePolledRead<Results>(key, fetcher, active);
}
