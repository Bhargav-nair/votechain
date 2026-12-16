'use client';

import { CheckSquare, ListChecks, Vote } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { useNow } from '@/hooks/useNow';
import { getDisplayPhase } from '@/lib/format';
import { Phase, type Election, type ReadState } from '@/types/votechain';

export function HomeStats({ elections }: { elections: ReadState<Election[]> }) {
  const now = useNow();
  const data = elections.data ?? [];

  let active = 0;
  let votes = 0n;

  for (const election of data) {
    if (getDisplayPhase(election, now) === Phase.Voting) active += 1;
    votes += election.totalVotes;
  }

  const items = [
    { label: 'Total elections', value: data.length.toString(), icon: ListChecks },
    { label: 'Active now', value: active.toString(), icon: Vote },
    { label: 'Votes recorded', value: votes.toString(), icon: CheckSquare },
  ];

  return (
    <dl
      aria-busy={elections.isLoading && elections.data === null}
      className="grid grid-cols-1 gap-4 sm:grid-cols-3"
    >
      {items.map((item) => (
        <Card key={item.label} className="flex items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <item.icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <dt className="text-sm text-slate-600">{item.label}</dt>
            <dd className="text-2xl font-semibold text-slate-900 tabular-nums">
              {elections.isLoading && elections.data === null ? (
                <Skeleton className="mt-1 h-7 w-12" />
              ) : (
                item.value
              )}
            </dd>
          </div>
        </Card>
      ))}
    </dl>
  );
}
