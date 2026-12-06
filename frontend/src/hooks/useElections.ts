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

/**
 * Reads every election in parallel. Ids 0..count are probed and zeroed structs are dropped,
 * so this is correct whether the contract numbers elections from 0 or from 1.
 */
export function useElections(): ReadState<Election[]> {
  const fetcher = useCallback(async (): Promise<Election[]> => {
    const contract = getReadContract();
    const count = Number((await contract.electionCount()) as bigint);
    if (!Number.isFinite(count) || count <= 0) return [];

    const ids = Array.from({ length: count + 1 }, (_, index) => index);
    const settled = await Promise.all(
      ids.map(async (id) => {
        try {
          return parseElection((await contract.getElection(BigInt(id))) as RawElection);
        } catch {
          // Slot does not exist on this contract's numbering scheme.
          return null;
        }
      }),
    );

    return settled
      .filter((election): election is Election => election !== null && !isEmptyElection(election))
      .sort((a, b) => (b.id > a.id ? 1 : b.id < a.id ? -1 : 0));
  }, []);

  return usePolledRead<Election[]>('elections', fetcher);
}
