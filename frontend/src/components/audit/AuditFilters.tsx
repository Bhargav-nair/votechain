'use client';

import { Search } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ACTIVITY_EVENT_TYPES } from '@/lib/web3/events';
import type { ActivityEventType, Election } from '@/types/votechain';
import { cn } from '@/lib/cn';

const TYPE_LABELS: Record<ActivityEventType, string> = {
  ElectionCreated: 'Election created',
  CandidateAdded: 'Candidate added',
  VoterRegistered: 'Voter registered',
  VoterRemoved: 'Voter removed',
  ElectionUpdated: 'Schedule updated',
  ElectionCancelled: 'Election cancelled',
  VoteCast: 'Vote cast',
  VoteCommitted: 'Sealed vote committed',
  VoteRevealed: 'Vote revealed',
};

export interface AuditFiltersProps {
  elections: Election[];
  electionFilter: string;
  onElectionChange: (value: string) => void;
  selectedTypes: Set<ActivityEventType>;
  onToggleType: (type: ActivityEventType) => void;
  onSelectAllTypes: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  matchCount: number;
  totalCount: number;
}

export function AuditFilters({
  elections,
  electionFilter,
  onElectionChange,
  selectedTypes,
  onToggleType,
  onSelectAllTypes,
  query,
  onQueryChange,
  matchCount,
  totalCount,
}: AuditFiltersProps) {
  const allSelected = selectedTypes.size === ACTIVITY_EVENT_TYPES.length;

  return (
    <Card>
      <CardHeader
        title="Filters"
        description="Filtering by election happens in the RPC query; the type and address filters apply to the log already loaded."
        action={
          <span className="text-sm whitespace-nowrap text-slate-600 tabular-nums">
            {matchCount} of {totalCount}
          </span>
        }
      />

      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Election"
            value={electionFilter}
            onChange={(event) => onElectionChange(event.target.value)}
            options={[
              { value: 'all', label: 'All elections' },
              ...elections.map((election) => ({
                value: election.id.toString(),
                label: `#${election.id.toString()} · ${election.title}`,
              })),
            ]}
          />

          <Input
            label="Address or transaction"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="0x… or part of an address"
            mono
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="flex w-full items-center justify-between gap-3 text-sm font-medium text-slate-900">
            <span>Event types</span>
            <button
              type="button"
              onClick={onSelectAllTypes}
              disabled={allSelected}
              className="rounded text-xs font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none disabled:text-slate-400 disabled:no-underline"
            >
              {allSelected ? 'All selected' : 'Select all'}
            </button>
          </legend>

          <div className="flex flex-wrap gap-2">
            {ACTIVITY_EVENT_TYPES.map((type) => {
              const selected = selectedTypes.has(type);

              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleType(type)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                    'focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none',
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  {TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>

          {selectedTypes.size === 0 && (
            <p className="text-sm text-rose-600">Pick at least one event type to see anything.</p>
          )}
        </fieldset>

        {query.trim().length > 0 && (
          <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Matching the wallet an event concerns, its transaction hash, or the sentence itself.
          </p>
        )}
      </div>
    </Card>
  );
}
