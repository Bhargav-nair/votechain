import { getAddress, isAddress, toBeHex } from 'ethers';
import { CONTRACT_ADDRESS } from '@/lib/config';
import { getContractInterface } from '@/lib/web3/contract';
import { getReadProvider } from '@/lib/web3/provider';
import type { ActivityEventType } from '@/types/votechain';

/**
 * Public RPC endpoints cap the block range of eth_getLogs (Sepolia providers commonly allow
 * 5,000 blocks per call), so every scan walks the chain in windows of this size.
 */
export const LOG_CHUNK_SIZE = 5_000;

/** Every event the contract emits, in lifecycle order. */
export const ACTIVITY_EVENT_TYPES: readonly ActivityEventType[] = [
  'ElectionCreated',
  'CandidateAdded',
  'VoterRegistered',
  'VoterRemoved',
  'ElectionUpdated',
  'ElectionCancelled',
  'VoteCast',
  'VoteCommitted',
  'VoteRevealed',
];

/** One contract log, decoded against the generated ABI. */
export interface DecodedLog {
  type: ActivityEventType;
  args: Record<string, unknown>;
  blockNumber: number;
  logIndex: number;
  txHash: string;
}

const topicCache = new Map<ActivityEventType, string>();

function topicFor(type: ActivityEventType): string {
  const cached = topicCache.get(type);
  if (cached) return cached;

  const fragment = getContractInterface().getEvent(type);
  if (!fragment) {
    throw new Error(
      `The VoteChain ABI has no "${type}" event. Deploy the contract to regenerate it.`,
    );
  }

  topicCache.set(type, fragment.topicHash);
  return fragment.topicHash;
}

function isActivityEventType(value: string): value is ActivityEventType {
  return (ACTIVITY_EVENT_TYPES as readonly string[]).includes(value);
}

/** Topic value of an indexed uint256 election id. */
export function electionTopic(electionId: bigint): string {
  return toBeHex(electionId, 32);
}

export interface FetchLogsOptions {
  fromBlock: number;
  toBlock: number;
  /** Narrows the scan with the indexed electionId topic (topic position 1 in all events). */
  electionId?: bigint | null;
  /** Event types to request. Defaults to every VoteChain event. */
  types?: readonly ActivityEventType[];
}

/**
 * Reads decoded VoteChain logs between two blocks in 5,000-block windows.
 *
 * All nine event signatures are requested in a single topic filter per window instead of one
 * queryFilter per event type, so a Sepolia scan costs one request per window rather than nine.
 */
export async function fetchContractLogs(options: FetchLogsOptions): Promise<DecodedLog[]> {
  const address = CONTRACT_ADDRESS;
  if (!address) return [];

  const fromBlock = Math.max(0, options.fromBlock);
  const toBlock = options.toBlock;
  if (toBlock < fromBlock) return [];

  resetCachesIfChainRestarted(toBlock);

  const types = options.types ?? ACTIVITY_EVENT_TYPES;
  const topics: Array<string | string[]> = [types.map(topicFor)];
  if (options.electionId !== undefined && options.electionId !== null) {
    topics.push(electionTopic(options.electionId));
  }

  const provider = getReadProvider();
  const iface = getContractInterface();
  const expectedAddress = address.toLowerCase();
  const collected: DecodedLog[] = [];

  for (let start = fromBlock; start <= toBlock; start += LOG_CHUNK_SIZE) {
    const end = Math.min(start + LOG_CHUNK_SIZE - 1, toBlock);
    const logs = await provider.getLogs({ address, topics, fromBlock: start, toBlock: end });

    for (const log of logs) {
      if (log.address.toLowerCase() !== expectedAddress) continue;

      let parsed;
      try {
        parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
      } catch {
        // A log from another contract at the same address, or an ABI that changed.
        continue;
      }

      if (!parsed || !isActivityEventType(parsed.name)) continue;

      collected.push({
        type: parsed.name,
        args: parsed.args.toObject(),
        blockNumber: log.blockNumber,
        logIndex: log.index,
        txHash: log.transactionHash,
      });
    }
  }

  return collected;
}

const blockTimestamps = new Map<number, number>();
const pendingTimestamps = new Map<number, Promise<number | null>>();
let highestBlockSeen = 0;

/** A local chain restarts at block 0, so cached timestamps must be dropped with it. */
function resetCachesIfChainRestarted(toBlock: number): void {
  if (toBlock < highestBlockSeen) {
    blockTimestamps.clear();
    pendingTimestamps.clear();
  }
  highestBlockSeen = Math.max(highestBlockSeen, toBlock);
}

/** Block timestamp in unix seconds, cached per block number, or null when unavailable. */
export function getBlockTimestamp(blockNumber: number): Promise<number | null> {
  const cached = blockTimestamps.get(blockNumber);
  if (cached !== undefined) return Promise.resolve(cached);

  const inFlight = pendingTimestamps.get(blockNumber);
  if (inFlight) return inFlight;

  const request = getReadProvider()
    .getBlock(blockNumber)
    .then((block) => {
      if (!block) return null;
      const seconds = Number(block.timestamp);
      blockTimestamps.set(blockNumber, seconds);
      return seconds;
    })
    .catch(() => null)
    .finally(() => {
      pendingTimestamps.delete(blockNumber);
    });

  pendingTimestamps.set(blockNumber, request);
  return request;
}

/** Resolves one timestamp per unique block number, reusing the per-block cache. */
export async function resolveBlockTimestamps(
  blockNumbers: number[],
): Promise<Map<number, number | null>> {
  const unique = [...new Set(blockNumbers)];
  const resolved = await Promise.all(
    unique.map(async (blockNumber) => {
      const timestamp = await getBlockTimestamp(blockNumber);
      return [blockNumber, timestamp] as const;
    }),
  );
  return new Map(resolved);
}

/**
 * Reads the new election id from the ElectionCreated event in a createElection receipt.
 * Never derived from electionCount, so two admins creating at once cannot swap ids.
 */
export function readElectionCreatedId(receipt: {
  logs: ReadonlyArray<{ address: string; topics: readonly string[]; data: string }>;
}): bigint | null {
  const expectedAddress = CONTRACT_ADDRESS?.toLowerCase() ?? null;
  const iface = getContractInterface();

  for (const log of receipt.logs) {
    if (expectedAddress && log.address.toLowerCase() !== expectedAddress) continue;

    let parsed;
    try {
      parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
    } catch {
      continue;
    }

    if (!parsed || parsed.name !== 'ElectionCreated') continue;

    const value: unknown = parsed.args[0];
    if (typeof value === 'bigint') return value;
    if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
    if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
    return null;
  }

  return null;
}

export function asBigInt(value: unknown): bigint | null {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
  return null;
}

export function asAddress(value: unknown): string | null {
  return typeof value === 'string' && isAddress(value) ? getAddress(value) : null;
}

export function asText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}
