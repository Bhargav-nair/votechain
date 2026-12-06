import { Award, BarChart3, Inbox, Users } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { AddressChip } from '@/components/ui/AddressChip';
import { EmptyState } from '@/components/ui/EmptyState';
import { buttonClassName } from '@/components/ui/Button';
import { formatPercent, percent, addressUrl } from '@/lib/format';
import { CHAIN_NAME, CONTRACT_ADDRESS } from '@/lib/config';
import type { Candidate, Election, Results } from '@/types/votechain';

interface ResultRow {
  id: bigint;
  name: string;
  votes: bigint;
  isWinner: boolean;
}

export function ResultsView({
  election,
  candidates,
  results,
}: {
  election: Election;
  candidates: Candidate[];
  results: Results;
}) {
  const winnerSet = new Set(results.winnerIds.map((id) => id.toString()));

  const rows: ResultRow[] = results.candidateIds
    .map((id, index) => ({
      id,
      name: candidates.find((candidate) => candidate.id === id)?.name ?? `Candidate #${id}`,
      votes: results.voteCounts[index] ?? 0n,
      isWinner: winnerSet.has(id.toString()),
    }))
    .sort((a, b) => (b.votes > a.votes ? 1 : b.votes < a.votes ? -1 : 0));

  const totalVotes = results.voteCounts.reduce((sum, value) => sum + value, 0n);
  const maxVotes = rows.reduce((maximum, row) => (row.votes > maximum ? row.votes : maximum), 0n);
  const tie = results.winnerIds.length > 1 && totalVotes > 0n;
  const turnout = percent(election.totalVotes, election.registeredVoterCount);
  const explorer = CONTRACT_ADDRESS ? addressUrl(CONTRACT_ADDRESS) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <ResultStat
          label="Votes counted"
          value={totalVotes.toString()}
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
        />
        <ResultStat
          label="Registered voters"
          value={election.registeredVoterCount.toString()}
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
        />
        <ResultStat
          label="Turnout"
          value={formatPercent(turnout)}
          icon={<Award className="h-5 w-5" aria-hidden="true" />}
        />
      </div>

      {totalVotes === 0n ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
          title="No votes were cast"
          description="This election ended without any counted votes. There is no winner."
        />
      ) : (
        <Card>
          <CardHeader
            title="Final tally"
            description={
              tie ? undefined : `Winner: ${rows.find((row) => row.isWinner)?.name ?? 'Unknown'}`
            }
            action={
              tie ? (
                <Badge tone="amber">Tie between {results.winnerIds.length} candidates</Badge>
              ) : (
                <Badge tone="emerald" dot>
                  Decided
                </Badge>
              )
            }
          />

          <ul className="flex flex-col gap-4">
            {rows.map((row) => {
              const share = percent(row.votes, totalVotes);
              const relativeWidth = maxVotes > 0n ? percent(row.votes, maxVotes) : 0;

              return (
                <li key={row.id.toString()}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 font-medium text-slate-900">
                      {row.name}
                      {row.isWinner && (
                        <Badge
                          tone="emerald"
                          icon={<Award className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          {tie ? 'Tied lead' : 'Winner'}
                        </Badge>
                      )}
                    </span>
                    <span className="shrink-0 text-sm text-slate-600 tabular-nums">
                      {row.votes.toString()} · {formatPercent(share)}
                    </span>
                  </div>

                  <div
                    className="h-3 w-full overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-valuenow={Math.round(share)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${row.name}: ${row.votes.toString()} votes, ${formatPercent(share)}`}
                  >
                    <div
                      className={
                        row.isWinner
                          ? 'h-full rounded-full bg-indigo-600'
                          : 'h-full rounded-full bg-slate-400'
                      }
                      style={{
                        width: `${Math.max(relativeWidth, row.votes > 0n ? 2 : 0)}%`,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Verify on-chain"
          description="Anyone can independently inspect the VoteChain contract and recount its final state."
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 text-sm text-slate-600">
            <span>
              Network: <span className="font-medium text-slate-900">{CHAIN_NAME}</span>
            </span>
            {CONTRACT_ADDRESS && <AddressChip address={CONTRACT_ADDRESS} label="Contract" />}
          </div>

          {explorer && (
            <a
              href={explorer}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({ variant: 'secondary' })}
            >
              Open block explorer
            </a>
          )}
        </div>
      </Card>
    </div>
  );
}

function ResultStat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="flex items-center gap-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
        {icon}
      </span>
      <div>
        <p className="text-sm text-slate-600">{label}</p>
        <p className="text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
      </div>
    </Card>
  );
}
