'use client';

import { useState } from 'react';
import { Inbox, Search, ServerCrash } from 'lucide-react';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Input } from '@/components/ui/Input';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { ElectionCard } from '@/components/elections/ElectionCard';
import { useNow } from '@/hooks/useNow';
import { getDisplayPhase } from '@/lib/format';
import { Phase, type Election, type ReadState } from '@/types/votechain';

type Filter = 'all' | 'active' | 'upcoming' | 'reveal' | 'ended';

const FILTER_PHASES: Record<Filter, Phase[] | null> = {
  all: null,
  active: [Phase.Voting],
  upcoming: [Phase.Setup],
  reveal: [Phase.Reveal],
  ended: [Phase.Ended, Phase.Cancelled],
};

export function ElectionList({ elections }: { elections: ReadState<Election[]> }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const now = useNow();

  const withPhase = (elections.data ?? []).map((election) => ({
    election,
    phase: getDisplayPhase(election, now),
  }));

  const counts: Record<Filter, number> = {
    all: withPhase.length,
    active: 0,
    upcoming: 0,
    reveal: 0,
    ended: 0,
  };

  for (const { phase } of withPhase) {
    if (phase === Phase.Voting) counts.active += 1;
    else if (phase === Phase.Setup) counts.upcoming += 1;
    else if (phase === Phase.Reveal) counts.reveal += 1;
    else counts.ended += 1;
  }

  const phases = FILTER_PHASES[filter];
  const search = query.trim().toLowerCase();
  const visible = withPhase.filter(
    ({ election, phase }) =>
      (phases === null || phases.includes(phase)) &&
      (search.length === 0 || election.title.toLowerCase().includes(search)),
  );

  const tabs: TabItem<Filter>[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'active', label: 'Active', count: counts.active },
    { value: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { value: 'reveal', label: 'Reveal', count: counts.reveal },
    { value: 'ended', label: 'Ended', count: counts.ended },
  ];

  return (
    <section aria-labelledby="elections-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h2 id="elections-heading" className="text-xl font-semibold text-slate-900">
          Elections
        </h2>
        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search elections by title"
            placeholder="Search by title"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <Tabs
        items={tabs}
        value={filter}
        onChange={setFilter}
        ariaLabel="Filter elections by phase"
      />

      {elections.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      ) : elections.error ? (
        <EmptyState
          tone="error"
          icon={<ServerCrash className="h-6 w-6" aria-hidden="true" />}
          title="Could not load elections"
          description={elections.error}
          action={
            <Button variant="secondary" onClick={elections.refetch}>
              Try again
            </Button>
          }
        />
      ) : withPhase.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title="No elections yet"
          description="Once an administrator creates the first election, it will appear here."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6" aria-hidden="true" />}
          title="No elections match your filters"
          description="Try a different phase or clear the search box."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(({ election, phase }) => (
            <li key={election.id.toString()}>
              <ElectionCard election={election} phase={phase} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
