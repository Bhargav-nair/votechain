'use client';

import { Clock } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/format';
import {
  localTimeZoneLabel,
  toUnixSeconds,
  windowMs,
  type ScheduleErrors,
  type ScheduleValues,
} from '@/lib/schedule';
import { MIN_REVEAL_WINDOW_SECONDS, MIN_VOTING_WINDOW_SECONDS } from '@/lib/config';
import { BallotMode } from '@/types/votechain';

export interface ScheduleFieldsProps {
  value: ScheduleValues;
  onChange: (value: ScheduleValues) => void;
  errors?: ScheduleErrors;
  showErrors?: boolean;
  ballotMode: BallotMode;
  disabled?: boolean;
  /** Shown above the inputs; the manage page reuses this component for editing. */
  note?: string;
}

const FIVE_MINUTES_MS = MIN_VOTING_WINDOW_SECONDS * 1000;

/** datetime-local inputs for the voting and reveal windows, with the same rules as the contract. */
export function ScheduleFields({
  value,
  onChange,
  errors = {},
  showErrors = false,
  ballotMode,
  disabled = false,
  note,
}: ScheduleFieldsProps) {
  const now = useNow();
  const sealed = ballotMode === BallotMode.Sealed;

  // useNow returns 0 on the server and during hydration, so the zone label never mismatches.
  const zone = now === 0 ? 'your local time zone' : localTimeZoneLabel();

  const votingWindow = windowMs(toUnixSeconds(value.startTime), toUnixSeconds(value.endTime));
  const revealWindow = windowMs(toUnixSeconds(value.endTime), toUnixSeconds(value.revealEndTime));

  const update = (patch: Partial<ScheduleValues>) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-col gap-4">
      {note && <p className="text-sm text-slate-600">{note}</p>}

      <p className="inline-flex items-start gap-1.5 text-sm text-slate-600">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Times are entered in <span className="font-medium text-slate-900">{zone}</span> and sent
          to the contract as unix seconds.
        </span>
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Input
          label="Voting opens"
          type="datetime-local"
          value={value.startTime}
          disabled={disabled}
          error={showErrors ? errors.startTime : undefined}
          onChange={(event) => update({ startTime: event.target.value })}
        />
        <Input
          label="Voting closes"
          type="datetime-local"
          value={value.endTime}
          disabled={disabled}
          error={showErrors ? errors.endTime : undefined}
          hint="At least 5 minutes after voting opens."
          onChange={(event) => update({ endTime: event.target.value })}
        />
        {sealed && (
          <Input
            label="Reveal window closes"
            type="datetime-local"
            value={value.revealEndTime}
            disabled={disabled}
            error={showErrors ? errors.revealEndTime : undefined}
            hint="At least 5 minutes after voting closes."
            onChange={(event) => update({ revealEndTime: event.target.value })}
          />
        )}
      </div>

      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <dt className="text-slate-600">Voting window</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {votingWindow === null || votingWindow < FIVE_MINUTES_MS
              ? 'needs at least 5 minutes'
              : formatDuration(votingWindow)}
          </dd>
        </div>
        {sealed && (
          <div className="flex items-center gap-2">
            <dt className="text-slate-600">Reveal window</dt>
            <dd className="font-medium text-slate-900 tabular-nums">
              {revealWindow === null || revealWindow < MIN_REVEAL_WINDOW_SECONDS * 1000
                ? 'needs at least 5 minutes'
                : formatDuration(revealWindow)}
            </dd>
          </div>
        )}
      </dl>

      {!sealed && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Open ballots have no reveal phase, so the reveal end time is sent as 0.
        </p>
      )}
    </div>
  );
}
