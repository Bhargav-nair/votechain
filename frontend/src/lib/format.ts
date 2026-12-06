import { CHAIN_NAME, EXPLORER_URL } from '@/lib/config';
import { BallotMode, Phase, type Election } from '@/types/votechain';

export function shortAddress(address: string | null | undefined, chars = 4): string {
  if (!address || address.length < 2 * chars + 2) return address ?? '';
  return `${address.slice(0, 2 + chars)}...${address.slice(-chars)}`;
}

export function shortHash(hash: string | null | undefined): string {
  if (!hash) return '';
  if (hash.length <= 20) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

function toMs(value: bigint | number | Date): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'bigint') return Number(value) * 1000;
  return value < 1e12 ? value * 1000 : value;
}

export function formatDateTime(value: bigint | number | Date): string {
  const ms = toMs(value);
  if (!Number.isFinite(ms) || ms <= 0) return 'Not set';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(ms),
  );
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case Phase.Setup:
      return 'Upcoming';
    case Phase.Voting:
      return 'Voting';
    case Phase.Reveal:
      return 'Reveal';
    case Phase.Ended:
      return 'Ended';
    case Phase.Cancelled:
      return 'Cancelled';
    default:
      return 'Unknown';
  }
}

export type PhaseTone = 'emerald' | 'amber' | 'slate' | 'rose';

export function phaseColor(phase: Phase): PhaseTone {
  switch (phase) {
    case Phase.Voting:
      return 'emerald';
    case Phase.Setup:
    case Phase.Reveal:
      return 'amber';
    case Phase.Cancelled:
      return 'rose';
    default:
      return 'slate';
  }
}

export function ballotModeLabel(mode: BallotMode): string {
  return mode === BallotMode.Sealed ? 'Sealed ballot' : 'Open ballot';
}

export function txUrl(hash: string): string | null {
  return EXPLORER_URL ? `${EXPLORER_URL}/tx/${hash}` : null;
}

export function addressUrl(address: string): string | null {
  return EXPLORER_URL ? `${EXPLORER_URL}/address/${address}` : null;
}

export function networkLabel(): string {
  return CHAIN_NAME;
}

/**
 * Phase derived from stored times and the supplied clock, so countdowns stay live between
 * polls. The contract's getPhase stays the source of truth for transactions.
 * A nowMs of 0 (server render) is treated as "clock not ready" and reports Setup.
 */
export function getDisplayPhase(election: Election, nowMs: number): Phase {
  if (election.cancelled) return Phase.Cancelled;
  const now = BigInt(Math.floor(nowMs / 1000));
  if (now < election.startTime) return Phase.Setup;
  if (now < election.endTime) return Phase.Voting;
  if (election.ballotMode === BallotMode.Sealed && now < election.revealEndTime)
    return Phase.Reveal;
  return Phase.Ended;
}

/** Unix seconds at which the current display phase ends, or null when nothing is pending. */
export function nextPhaseBoundary(election: Election, phase: Phase): bigint | null {
  switch (phase) {
    case Phase.Setup:
      return election.startTime;
    case Phase.Voting:
      return election.endTime;
    case Phase.Reveal:
      return election.revealEndTime;
    default:
      return null;
  }
}

/** Unix seconds at which results become public. */
export function resultsAvailableAt(election: Election): bigint {
  return election.ballotMode === BallotMode.Sealed ? election.revealEndTime : election.endTime;
}

export function percent(part: bigint, whole: bigint): number {
  if (whole === 0n) return 0;
  return Number((part * 10000n) / whole) / 100;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(value % 1 === 0 ? 0 : 1)}%`;
}
