'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { TxStatus } from '@/components/tx/TxStatus';
import { CandidateFieldList } from '@/components/admin/CandidateFieldList';
import {
  candidateRowsValid,
  newCandidateRow,
  validateCandidates,
  type CandidateDraft,
  type CandidateRowErrors,
} from '@/components/admin/electionDraft';
import { useTransaction } from '@/hooks/useTransaction';
import { MAX_CANDIDATES } from '@/lib/config';
import type { Candidate } from '@/types/votechain';

/**
 * Adds candidates to an election that is still in Setup. The remaining slots up to the
 * contract's 20-candidate cap are the only ones on offer.
 */
export function CandidatesPanel({
  electionId,
  candidates,
}: {
  electionId: bigint;
  candidates: Candidate[];
}) {
  const tx = useTransaction();
  const [rows, setRows] = useState<CandidateDraft[]>(() => [newCandidateRow()]);
  const [showErrors, setShowErrors] = useState(false);

  const remaining = MAX_CANDIDATES - candidates.length;
  const existingNames = useMemo(
    () => new Set(candidates.map((candidate) => candidate.name.trim().toLowerCase())),
    [candidates],
  );

  const errors = useMemo<CandidateRowErrors[]>(() => {
    const base = validateCandidates(rows);
    return rows.map((row, index) => {
      const rowErrors = base[index] ?? {};
      const name = row.name.trim().toLowerCase();
      if (!rowErrors.name && name.length > 0 && existingNames.has(name)) {
        return { ...rowErrors, name: 'This candidate is already registered.' };
      }
      return rowErrors;
    });
  }, [rows, existingNames]);

  const filled = rows.filter((row) => row.name.trim().length > 0);
  const activeErrors = rows
    .filter((row) => row.name.trim().length > 0 || row.info.trim().length > 0)
    .map((row) => errors[rows.indexOf(row)] ?? {});
  const canSubmit =
    filled.length > 0 &&
    filled.length <= remaining &&
    candidateRowsValid(activeErrors) &&
    !tx.isBusy;

  const submit = async () => {
    if (!canSubmit) {
      setShowErrors(true);
      return;
    }

    const names = filled.map((row) => row.name.trim());
    const infos = filled.map((row) => row.info.trim());

    const receipt = await tx.run((contract) => contract.addCandidates(electionId, names, infos), {
      successMessage: `${names.length} candidate${names.length === 1 ? '' : 's'} added`,
    });

    if (receipt) {
      setRows([newCandidateRow()]);
      setShowErrors(false);
    }
  };

  if (remaining <= 0) {
    return (
      <Card>
        <CardHeader
          title="Candidates"
          description={`${candidates.length} of ${MAX_CANDIDATES} slots used`}
        />
        <p className="text-sm text-slate-600">
          This election has reached the contract limit of {MAX_CANDIDATES} candidates. No more can
          be added.
        </p>
      </Card>
    );
  }

  const totalAfterAdd = candidates.length + filled.length;

  return (
    <Card>
      <CardHeader
        title="Add candidates"
        description={`${candidates.length} registered, ${remaining} slot${remaining === 1 ? '' : 's'} left`}
      />

      {candidates.length > 0 && (
        <ol className="mb-5 flex flex-col gap-2">
          {candidates.map((candidate) => (
            <li
              key={candidate.id.toString()}
              className="rounded-lg border border-slate-200 px-3 py-2"
            >
              <p className="text-sm font-medium text-slate-900">
                #{candidate.id.toString()} {candidate.name}
              </p>
              {candidate.info && <p className="text-xs text-slate-600">{candidate.info}</p>}
            </li>
          ))}
        </ol>
      )}

      <CandidateFieldList
        rows={rows}
        onChange={setRows}
        errors={errors}
        showErrors={showErrors}
        maxRows={remaining}
        minRows={0}
        disabled={tx.isBusy}
        addLabel="Add another candidate"
      />

      {totalAfterAdd < 2 && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            An election needs at least 2 candidates before anyone can vote. Voting reverts with
            ElectionNotReady until then.
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <div>
          <Button onClick={() => void submit()} loading={tx.isBusy} disabled={filled.length === 0}>
            Add{' '}
            {filled.length === 0
              ? 'candidate'
              : `${filled.length} candidate${filled.length === 1 ? '' : 's'}`}
          </Button>
        </div>
        <TxStatus state={tx.state} hash={tx.hash} error={tx.error} />
      </div>
    </Card>
  );
}
