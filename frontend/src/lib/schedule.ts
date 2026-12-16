import { MIN_REVEAL_WINDOW_SECONDS, MIN_VOTING_WINDOW_SECONDS } from '@/lib/config';
import { BallotMode } from '@/types/votechain';

/**
 * The contract rejects a start time that is not strictly in the future, so the form insists
 * on a buffer long enough for the create transaction to be signed and mined.
 */
export const START_BUFFER_SECONDS = 120;

export interface ScheduleValues {
  /** Value of a datetime-local input, in the browser's local time. */
  startTime: string;
  endTime: string;
  revealEndTime: string;
}

export type ScheduleField = keyof ScheduleValues;
export type ScheduleErrors = Partial<Record<ScheduleField | 'range', string>>;

/** datetime-local ("YYYY-MM-DDTHH:mm", local time) to unix seconds, or null when unparsable. */
export function toUnixSeconds(value: string): bigint | null {
  if (!value) return null;
  const milliseconds = new Date(value).getTime();
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return null;
  return BigInt(Math.floor(milliseconds / 1000));
}

/** Unix seconds to a datetime-local value in the browser's local time. */
export function toDateTimeLocal(value: bigint | number): string {
  const seconds = typeof value === 'bigint' ? Number(value) : value;
  if (!Number.isFinite(seconds) || seconds <= 0) return '';

  const date = new Date(seconds * 1000);
  const pad = (input: number) => String(input).padStart(2, '0');

  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join('T');
}

/** The browser's time zone and current UTC offset, for the "times are in ..." note. */
export function localTimeZoneLabel(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absolute = Math.abs(offsetMinutes);
    const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
    const minutes = String(absolute % 60).padStart(2, '0');
    return `${zone} (UTC${sign}${hours}:${minutes})`;
  } catch {
    return 'your local time zone';
  }
}

/** Length of a window in milliseconds, or null when either end is missing or out of order. */
export function windowMs(from: bigint | null, to: bigint | null): number | null {
  if (from === null || to === null) return null;
  const seconds = Number(to - from);
  return seconds > 0 ? seconds * 1000 : null;
}

/** Reveal end time to send: always 0 for Open ballots, as the contract requires. */
export function revealEndTimeFor(mode: BallotMode, revealEndTime: string): bigint {
  return mode === BallotMode.Sealed ? (toUnixSeconds(revealEndTime) ?? 0n) : 0n;
}

/**
 * Applies the rules the contract enforces, plus the 2-minute start buffer the UI adds so a
 * transaction is never mined after the voting window has already opened.
 */
export function validateSchedule(
  values: ScheduleValues,
  ballotMode: BallotMode,
  nowMs: number,
): ScheduleErrors {
  const errors: ScheduleErrors = {};
  const nowSeconds = BigInt(Math.floor(nowMs / 1000));
  const sealed = ballotMode === BallotMode.Sealed;

  const start = toUnixSeconds(values.startTime);
  const end = toUnixSeconds(values.endTime);
  const reveal = toUnixSeconds(values.revealEndTime);

  if (start === null) {
    errors.startTime = 'Choose when voting opens.';
  } else if (start < nowSeconds + BigInt(START_BUFFER_SECONDS)) {
    errors.startTime =
      'Voting must start at least 2 minutes from now, so the transaction has time to confirm.';
  }

  if (end === null) {
    errors.endTime = 'Choose when voting closes.';
  } else if (start !== null && end < start + BigInt(MIN_VOTING_WINDOW_SECONDS)) {
    errors.endTime = 'The voting window must be at least 5 minutes.';
  }

  if (sealed) {
    if (reveal === null) {
      errors.revealEndTime = 'Choose when the reveal window closes.';
    } else if (end !== null && reveal < end + BigInt(MIN_REVEAL_WINDOW_SECONDS)) {
      errors.revealEndTime = 'The reveal window must be at least 5 minutes.';
    }
  }

  return errors;
}

export function hasScheduleErrors(errors: ScheduleErrors): boolean {
  return Object.values(errors).some((message) => Boolean(message));
}
