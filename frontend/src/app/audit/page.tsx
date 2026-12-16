'use client';

import { useMemo, useState } from 'react';
import { Eye, ShieldQuestion } from 'lucide-react';
import { ActivityFeed } from '@/components/audit/ActivityFeed';
import { AuditFilters } from '@/components/audit/AuditFilters';
import { VoterLookup } from '@/components/audit/VoterLookup';
import { Card } from '@/components/ui/Card';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useActivity } from '@/hooks/useActivity';
import { useElections } from '@/hooks/useElections';
import { ACTIVITY_EVENT_TYPES } from '@/lib/web3/events';
import { IS_DEPLOYED } from '@/lib/config';
import type { ActivityEventType } from '@/types/votechain';

export default function AuditPage() {
  const elections = useElections();

  const [electionFilter, setElectionFilter] = useState('all');
  const [selectedTypes, setSelectedTypes] = useState<Set<ActivityEventType>>(
    () => new Set(ACTIVITY_EVENT_TYPES),
  );
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const electionId = useMemo(() => {
    if (electionFilter === 'all') return null;
    return /^\d{1,18}$/.test(electionFilter) ? BigInt(electionFilter) : null;
  }, [electionFilter]);

  const activity = useActivity(electionId);
  const allEvents = useMemo(() => activity.data ?? [], [activity.data]);

  const visibleEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return allEvents.filter((event) => {
      if (!selectedTypes.has(event.type)) return false;
      if (!needle) return true;

      const actor = event.actor?.toLowerCase() ?? '';
      return (
        actor.includes(needle) ||
        event.txHash.toLowerCase().includes(needle) ||
        event.summary.toLowerCase().includes(needle)
      );
    });
  }, [allEvents, query, selectedTypes]);

  const changeElection = (value: string) => {
    setElectionFilter(value);
    setPage(0);
  };

  const changeQuery = (value: string) => {
    setQuery(value);
    setPage(0);
  };

  const toggleType = (type: ActivityEventType) => {
    setSelectedTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
    setPage(0);
  };

  const selectAllTypes = () => {
    setSelectedTypes(new Set(ACTIVITY_EVENT_TYPES));
    setPage(0);
  };

  if (!IS_DEPLOYED) return <NotDeployedNotice />;

  const hasFilters =
    electionFilter !== 'all' ||
    query.trim().length > 0 ||
    selectedTypes.size !== ACTIVITY_EVENT_TYPES.length;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Audit trail
        </h1>
        <p className="max-w-3xl text-slate-600">
          Every election, registration, candidacy and ballot the contract has emitted, newest first.
          This page reads logs only: no wallet, no signing, nothing to install.
        </p>
      </header>

      <AuditFilters
        elections={elections.data ?? []}
        electionFilter={electionFilter}
        onElectionChange={changeElection}
        selectedTypes={selectedTypes}
        onToggleType={toggleType}
        onSelectAllTypes={selectAllTypes}
        query={query}
        onQueryChange={changeQuery}
        matchCount={visibleEvents.length}
        totalCount={allEvents.length}
      />

      <section aria-labelledby="audit-log-heading" className="flex flex-col gap-3">
        <h2 id="audit-log-heading" className="text-lg font-semibold text-slate-900">
          Event log
        </h2>
        <ActivityFeed
          events={visibleEvents}
          isLoading={activity.isLoading}
          error={activity.error}
          onRetry={activity.refetch}
          page={page}
          onPageChange={setPage}
          hasFilters={hasFilters}
        />
      </section>

      <VoterLookup elections={elections.data ?? []} />

      <Card className="border-slate-200 bg-slate-50/60">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm">
            <ShieldQuestion className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              What this page can and cannot see
            </h2>
            <ul className="mt-2 flex flex-col gap-2 text-sm text-slate-700">
              <li className="flex items-start gap-2">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  In an <span className="font-medium">Open</span> election the choice is public by
                  design: every VoteCast event records which wallet voted for which candidate, and
                  the running tally is readable while voting is still open.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  In a <span className="font-medium">Sealed</span> election only a commitment hash
                  is written while voting runs. The choice becomes public when the voter reveals it,
                  and ballots that are never revealed are never counted.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  Addresses are <span className="font-medium">pseudonymous, not anonymous</span>.
                  Anyone who can link a wallet to a person can follow that wallet through every
                  election on this contract. Institutional identity checks happen off-chain and are
                  never stored here.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
