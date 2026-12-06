'use client';

import { useCallback } from 'react';
import { getReadContract, parseCandidate, type RawCandidate } from '@/lib/web3/contract';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { Candidate, ReadState } from '@/types/votechain';

export function useCandidates(electionId: bigint | null): ReadState<Candidate[]> {
  const key = electionId === null ? 'candidates:none' : `candidates:${electionId}`;

  const fetcher = useCallback(async (): Promise<Candidate[]> => {
    if (electionId === null) return [];
    const contract = getReadContract();
    const raws = (await contract.getCandidates(electionId)) as RawCandidate[];
    return raws.map(parseCandidate);
  }, [electionId]);

  return usePolledRead<Candidate[]>(key, fetcher, electionId !== null);
}
