'use client';

import { useCallback } from 'react';
import { getReadContract } from '@/lib/web3/contract';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { ReadState, VoterStatus } from '@/types/votechain';

export function useVoterStatus(
  electionId: bigint | null,
  account: string | null,
): ReadState<VoterStatus> {
  const enabled = electionId !== null && account !== null;
  const key = enabled ? `voter:${electionId}:${account}` : 'voter:none';

  const fetcher = useCallback(async (): Promise<VoterStatus> => {
    if (electionId === null || !account) {
      return { registered: false, voted: false, revealed: false };
    }
    const contract = getReadContract();
    const result = (await contract.getVoterStatus(electionId, account)) as [
      boolean,
      boolean,
      boolean,
    ];
    return {
      registered: Boolean(result[0]),
      voted: Boolean(result[1]),
      revealed: Boolean(result[2]),
    };
  }, [electionId, account]);

  return usePolledRead<VoterStatus>(key, fetcher, enabled);
}
