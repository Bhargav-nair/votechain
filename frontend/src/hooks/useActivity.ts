'use client';

import { useCallback } from 'react';
import { DEPLOY_BLOCK } from '@/lib/config';
import {
  asAddress,
  asBigInt,
  asText,
  fetchContractLogs,
  resolveBlockTimestamps,
  type DecodedLog,
} from '@/lib/web3/events';
import { getReadProvider } from '@/lib/web3/provider';
import { usePolledRead } from '@/hooks/usePolledRead';
import type { ActivityEvent, ActivityEventType, ReadState } from '@/types/votechain';

interface ScanState {
  latestBlock: number;
  events: ActivityEvent[];
  /** Guards against a duplicate merge when two scans overlap (StrictMode, slow RPC). */
  seen: Set<string>;
}

/** Scans are cached per election filter, so every poll only reads blocks added since the last one. */
const scans = new Map<string, ScanState>();

function scanKey(electionId: bigint | null): string {
  return electionId === null ? 'activity:all' : `activity:${electionId}`;
}

/**
 * The contract's event history, newest first, for the audit trail.
 *
 * Reads from DEPLOY_BLOCK to the latest block in 5,000-block windows, decodes every event,
 * resolves block timestamps once per block and re-polls every POLL_INTERVAL_MS. Passing an
 * election id filters on the indexed topic inside the RPC query itself.
 */
export function useActivity(electionId: bigint | null = null): ReadState<ActivityEvent[]> {
  const key = scanKey(electionId);

  const fetcher = useCallback(async (): Promise<ActivityEvent[]> => {
    const latestBlock = await getReadProvider().getBlockNumber();

    let state = scans.get(key);
    if (!state || latestBlock < state.latestBlock) {
      // First scan, or a local chain that was restarted under us.
      state = { latestBlock: DEPLOY_BLOCK - 1, events: [], seen: new Set<string>() };
      scans.set(key, state);
    }

    const fromBlock = Math.max(DEPLOY_BLOCK, state.latestBlock + 1);
    if (fromBlock > latestBlock) return state.events;

    const logs = await fetchContractLogs({ fromBlock, toBlock: latestBlock, electionId });
    const timestamps = await resolveBlockTimestamps(logs.map((log) => log.blockNumber));

    const fresh = logs
      .map((log) => toActivityEvent(log, timestamps))
      .sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex);

    const additions: ActivityEvent[] = [];
    for (const event of fresh) {
      if (state.seen.has(event.key)) continue;
      state.seen.add(event.key);
      additions.push(event);
    }

    if (additions.length > 0) state.events = [...additions, ...state.events];
    state.latestBlock = latestBlock;

    return state.events;
  }, [electionId, key]);

  return usePolledRead<ActivityEvent[]>(key, fetcher);
}

function toActivityEvent(
  log: DecodedLog,
  timestamps: Map<number, number | null>,
): ActivityEvent {
  const actor =
    log.type === 'ElectionCreated' ? asAddress(log.args.creator) : asAddress(log.args.voter);

  return {
    key: `${log.blockNumber}-${log.logIndex}`,
    type: log.type,
    electionId: asBigInt(log.args.electionId),
    actor,
    candidateId: asBigInt(log.args.candidateId),
    summary: describe(log.type, log.args),
    blockNumber: log.blockNumber,
    logIndex: log.logIndex,
    txHash: log.txHash,
    timestamp: timestamps.get(log.blockNumber) ?? null,
  };
}

/**
 * The sentence that follows the actor chip on the audit page. Events with an actor read as
 * "<address> voted for candidate #2 in election #1"; events without one stand alone.
 */
export function describe(type: ActivityEventType, args: Record<string, unknown>): string {
  const electionId = asBigInt(args.electionId);
  const election = electionId === null ? 'an election' : `election #${electionId}`;
  const candidateId = asBigInt(args.candidateId);
  const candidate = candidateId === null ? 'a candidate' : `candidate #${candidateId}`;

  switch (type) {
    case 'ElectionCreated': {
      const title = asText(args.title);
      const article = asBigInt(args.ballotMode) === 1n ? 'a sealed ballot' : 'an open ballot';
      return title
        ? `created ${election} "${title}" as ${article}`
        : `created ${election} as ${article}`;
    }
    case 'CandidateAdded': {
      const name = asText(args.name);
      return name
        ? `${capitalise(candidate)} "${name}" was added to ${election}`
        : `${capitalise(candidate)} was added to ${election}`;
    }
    case 'VoterRegistered':
      return `was added to the voter roll of ${election}`;
    case 'VoterRemoved':
      return `was removed from the voter roll of ${election}`;
    case 'ElectionUpdated':
      return `The schedule of ${election} was updated`;
    case 'ElectionCancelled':
      return `${capitalise(election)} was cancelled`;
    case 'VoteCast':
      return `voted for ${candidate} in ${election}`;
    case 'VoteCommitted':
      return `submitted a sealed vote in ${election}`;
    case 'VoteRevealed':
      return `revealed a vote for ${candidate} in ${election}`;
    default:
      return `an unknown event was recorded in ${election}`;
  }
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
