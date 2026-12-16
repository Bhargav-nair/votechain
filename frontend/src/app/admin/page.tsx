'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { FilePlus2, Inbox, ServerCrash, Settings2 } from 'lucide-react';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { BallotModeBadge } from '@/components/ui/BallotModeBadge';
import { Button, buttonClassName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PhaseBadge } from '@/components/ui/PhaseBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useElections } from '@/hooks/useElections';
import { useNow } from '@/hooks/useNow';
import { useWallet } from '@/context/WalletContext';
import { formatDateTime, getDisplayPhase } from '@/lib/format';

export default function AdminPage() {
  return (
    <AdminGuard>
      <AdminDashboard />
    </AdminGuard>
  );
}

function AdminDashboard() {
  const wallet = useWallet();
  const elections = useElections();
  const now = useNow();

  const rows = useMemo(() => {
    const all = elections.data ?? [];
    const account = wallet.account?.toLowerCase() ?? null;

    const ownElections = wallet.isAdmin
      ? all.filter((election) => account !== null && election.creator.toLowerCase() === account)
      : [];
    const visible = wallet.isDefaultAdmin ? all : ownElections;

    return visible.map((election) => ({
      election,
      phase: getDisplayPhase(election, now),
    }));
  }, [elections.data, now, wallet.account, wallet.isAdmin, wallet.isDefaultAdmin]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Election administration
          </h1>
          <p className="text-slate-600">
            {wallet.isDefaultAdmin
              ? 'You hold DEFAULT_ADMIN_ROLE, so every election is listed here.'
              : 'Elections created by this wallet. Each one stays editable until voting opens.'}
          </p>
        </div>

        <Link href="/admin/new" className={buttonClassName({ className: 'shrink-0' })}>
          <FilePlus2 className="h-5 w-5" aria-hidden="true" />
          Create election
        </Link>
      </header>

      {elections.isLoading ? (
        <Card>
          <div className="flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        </Card>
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
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title="No elections yet"
          description={
            wallet.isDefaultAdmin
              ? 'Nothing has been created on this contract. Start with a title, a schedule and at least two candidates.'
              : 'This wallet has not created any elections. Create one, or ask a Default Admin to grant you the Election Admin role.'
          }
          action={
            <Link href="/admin/new" className={buttonClassName()}>
              <FilePlus2 className="h-5 w-5" aria-hidden="true" />
              Create election
            </Link>
          }
        />
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <caption className="sr-only">Elections this wallet can manage</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs tracking-wide text-slate-500 uppercase">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Election
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Mode
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Phase
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Candidates
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Voters
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Manage
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ election, phase }) => (
                  <tr key={election.id.toString()} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{election.title}</p>
                      <p className="text-xs text-slate-500">
                        #{election.id.toString()} · opens {formatDateTime(election.startTime)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <BallotModeBadge mode={election.ballotMode} />
                    </td>
                    <td className="px-4 py-3">
                      <PhaseBadge phase={phase} />
                    </td>
                    <td className="px-4 py-3 text-right text-slate-900 tabular-nums">
                      {election.candidateCount.toString()}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-900 tabular-nums">
                      {election.registeredVoterCount.toString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/elections/${election.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-indigo-600 hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
                      >
                        <Settings2 className="h-4 w-4" aria-hidden="true" />
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className="text-sm text-slate-600">
        Candidate lists, voter rolls and schedules are editable only in Setup. Once the start time
        passes, the contract rejects every management call with WrongPhase.
      </p>
    </div>
  );
}
