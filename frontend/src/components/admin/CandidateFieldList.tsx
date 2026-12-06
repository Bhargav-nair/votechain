'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  newCandidateRow,
  type CandidateDraft,
  type CandidateRowErrors,
} from '@/components/admin/electionDraft';
import { MAX_CANDIDATE_INFO_BYTES, MAX_CANDIDATE_NAME_BYTES } from '@/lib/config';

export interface CandidateFieldListProps {
  rows: CandidateDraft[];
  onChange: (rows: CandidateDraft[]) => void;
  errors?: CandidateRowErrors[];
  showErrors?: boolean;
  maxRows: number;
  minRows?: number;
  disabled?: boolean;
  addLabel?: string;
}

/** Editable candidate rows, used both when creating an election and when adding to one. */
export function CandidateFieldList({
  rows,
  onChange,
  errors = [],
  showErrors = false,
  maxRows,
  minRows = 0,
  disabled = false,
  addLabel = 'Add candidate',
}: CandidateFieldListProps) {
  const atLimit = rows.length >= maxRows;

  const update = (index: number, patch: Partial<Pick<CandidateDraft, 'name' | 'info'>>) => {
    onChange(rows.map((row, position) => (position === index ? { ...row, ...patch } : row)));
  };

  const remove = (index: number) => {
    onChange(rows.filter((_, position) => position !== index));
  };

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">
          No candidates yet.
        </p>
      )}

      {rows.map((row, index) => {
        const rowErrors = errors[index];

        return (
          <div
            key={row.key}
            className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start"
          >
            <Input
              label={`Candidate ${index + 1} name`}
              value={row.name}
              disabled={disabled}
              maxLength={MAX_CANDIDATE_NAME_BYTES * 2}
              error={showErrors ? rowErrors?.name : undefined}
              onChange={(event) => update(index, { name: event.target.value })}
            />
            <Input
              label="Details (optional)"
              value={row.info}
              disabled={disabled}
              maxLength={MAX_CANDIDATE_INFO_BYTES * 2}
              error={showErrors ? rowErrors?.info : undefined}
              onChange={(event) => update(index, { info: event.target.value })}
            />
            <div className="sm:pt-6">
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled || rows.length <= minRows}
                onClick={() => remove(index)}
                aria-label={`Remove candidate ${index + 1}`}
                title={
                  rows.length <= minRows
                    ? `An election needs at least ${minRows} candidate${minRows === 1 ? '' : 's'}.`
                    : 'Remove this candidate'
                }
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || atLimit}
          onClick={() => onChange([...rows, newCandidateRow()])}
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
        >
          {addLabel}
        </Button>
        <span className="text-xs text-slate-600">
          {rows.length} of {maxRows} slots used
        </span>
      </div>
    </div>
  );
}
