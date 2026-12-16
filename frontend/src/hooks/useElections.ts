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

/**
 * Reads every election in parallel. Ids 0..count are probed and zeroed structs are dropped,
 * so this is correct whether the contract numbers elections from 0 or from 1.
 */
export function useElections(): ReadState<Election[]> {
  const fetcher = useCallback(async (): Promise<Election[]> => {
    const contract = getReadContract();
    const [rawCount, latestBlock] = await Promise.all([
      contract.electionCount() as Promise<bigint>,
      getReadProvider()
        .getBlock('latest')
        .catch(() => null),
    ]);
    if (latestBlock) syncChainClock(Number(latestBlock.timestamp));
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count <= 0) return [];

    const ids = Array.from({ length: count }, (_, index) => index + 1);
    const settled = await Promise.all(
      ids.map(async (id) => {
        try {
          return parseElection((await contract.getElection(BigInt(id))) as RawElection);
        } catch (err) {
          if (isInvalidElectionError(err)) return null;
          throw err;
        }
      }),
    );

    return settled
      .filter((election): election is Election => election !== null && !isEmptyElection(election))
      .sort((a, b) => (b.id > a.id ? 1 : b.id < a.id ? -1 : 0));
  }, []);

  return usePolledRead<Election[]>('elections', fetcher);
}
