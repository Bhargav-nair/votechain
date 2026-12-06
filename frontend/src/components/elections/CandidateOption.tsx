'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Candidate } from '@/types/votechain';

export function CandidateOption({
  candidate,
  name,
  selected,
  disabled = false,
  onSelect,
  showCount = false,
}: {
  candidate: Candidate;
  name: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: (candidateId: bigint) => void;
  showCount?: boolean;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
        'focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-1',
        selected
          ? 'border-indigo-600 bg-indigo-50/60'
          : disabled
            ? 'border-slate-200 bg-white'
            : 'border-slate-200 bg-white hover:border-slate-300',
        disabled && 'cursor-not-allowed opacity-70',
      )}
    >
      <input
        type="radio"
        name={name}
        value={candidate.id.toString()}
        checked={selected}
        disabled={disabled}
        onChange={() => onSelect(candidate.id)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
          selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white',
        )}
      >
        {selected && <Check className="h-3 w-3" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-3">
          <span className="font-medium text-slate-900">{candidate.name}</span>
          {showCount && (
            <span className="shrink-0 text-sm text-slate-600 tabular-nums">
              {candidate.voteCount.toString()} votes
            </span>
          )}
        </span>
        {candidate.info && (
          <span className="mt-0.5 block text-sm text-slate-600">{candidate.info}</span>
        )}
      </span>
    </label>
  );
}
