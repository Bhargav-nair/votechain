'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { TxStatus } from '@/components/tx/TxStatus';
import { ScheduleFields } from '@/components/admin/ScheduleFields';
import { useNow } from '@/hooks/useNow';
import { useTransaction } from '@/hooks/useTransaction';
import {
  hasScheduleErrors,
  revealEndTimeFor,
  toDateTimeLocal,
  toUnixSeconds,
  validateSchedule,
  type ScheduleErrors,
  type ScheduleValues,
} from '@/lib/schedule';
import type { Election } from '@/types/votechain';

/** Reschedules an election while it is in Setup, with the same rules as the create form. */
export function SchedulePanel({ election }: { election: Election }) {
  const tx = useTransaction();
  const now = useNow();

  const [value, setValue] = useState<ScheduleValues>(() => ({
    startTime: toDateTimeLocal(election.startTime),
    endTime: toDateTimeLocal(election.endTime),
    revealEndTime: toDateTimeLocal(election.revealEndTime),
  }));
  const [showErrors, setShowErrors] = useState(false);
  const [errors, setErrors] = useState<ScheduleErrors>({});

  const save = async () => {
    const next = validateSchedule(value, election.ballotMode, now);
    setErrors(next);

    if (hasScheduleErrors(next)) {
      setShowErrors(true);
      return;
    }

    setShowErrors(false);
    await tx.run(
      (contract) =>
        contract.updateElectionTimes(
          election.id,
          toUnixSeconds(value.startTime) ?? 0n,
          toUnixSeconds(value.endTime) ?? 0n,
          revealEndTimeFor(election.ballotMode, value.revealEndTime),
        ),
      { successMessage: 'Election schedule updated' },
    );
  };

  return (
    <Card>
      <CardHeader
        title="Schedule"
        description="Changing the schedule is a transaction. The contract rejects a start time that is not in the future, a voting window under 5 minutes, or a sealed reveal window under 5 minutes."
      />

      <ScheduleFields
        value={value}
        onChange={setValue}
        errors={errors}
        showErrors={showErrors}
        ballotMode={election.ballotMode}
        disabled={tx.isBusy}
      />

      <div className="mt-4 flex flex-col gap-3">
        <div>
          <Button onClick={() => void save()} loading={tx.isBusy}>
            Update schedule
          </Button>
        </div>
        <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
      </div>
    </Card>
  );
}
