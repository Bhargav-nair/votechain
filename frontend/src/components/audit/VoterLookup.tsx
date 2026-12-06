'use client';

import { useState } from 'react';
import { getAddress, isAddress } from 'ethers';
import { CircleCheck, CircleX, UserSearch } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useVoterStatus } from '@/hooks/useVoterStatus';
import { BallotMode, type Election } from '@/types/votechain';

/**
 * Public lookup of one wallet's ballot status, straight from getVoterStatus.
 * It reveals no choice, only whether the address registered, cast or revealed a ballot.
 */
export function VoterLookup({ elections }: { elections: Election[] }) {
  const [electionInput, setElectionInput] = useState('');
  const [addressInput, setAddressInput] = useState('');

  const electionId = /^\d{1,18}$/.test(electionInput.trim()) && Number(electionInput) > 0
    ? BigInt(electionInput.trim())
    : null;

  const trimmedAddress = addressInput.trim();
  const account = trimmedAddress.length > 0 && isAddress(trimmedAddress) ? getAddress(trimmedAddress) : null;

  const status = useVoterStatus(electionId, account);

  const election = electionId === null ? null : (elections.find((item) => item.id === electionId) ?? null);
  const sealed = election?.ballotMode === BallotMode.Sealed;

  const addressError =
    trimmedAddress.length > 0 && account === null ? 'That is not a valid address.' : undefined;

  return (
    <Card>
      <CardHeader
        title="Check a voter"
        description="Look up one wallet without connecting anything. Answers come from getVoterStatus on-chain."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Election id"
          inputMode="numeric"
          value={electionInput}
          onChange={(event) => setElectionInput(event.target.value)}
          placeholder="1"
          hint={election ? `#${election.id.toString()} ${election.title}` : 'Election ids start at 1.'}
        />

        <Input
          label="Voter address"
          value={addressInput}
          onChange={(event) => setAddressInput(event.target.value)}
          placeholder="0x…"
          mono
          error={addressError}
        />
      </div>

      {elections.length > 0 && (
        <div className="mt-4">
          <Select
            label="Or pick an election"
            value={electionInput}
            onChange={(event) => setElectionInput(event.target.value)}
            options={[
              { value: '', label: 'Choose…' },
              ...elections.map((item) => ({
                value: item.id.toString(),
                label: `#${item.id.toString()} · ${item.title}`,
              })),
            ]}
          />
        </div>
      )}

      <div className="mt-5 border-t border-slate-200 pt-5">
        {electionId === null || account === null ? (
          <p className="inline-flex items-center gap-2 text-sm text-slate-600">
            <UserSearch className="h-4 w-4" aria-hidden="true" />
            Enter an election id and a wallet address to check its status.
          </p>
        ) : status.isLoading ? (
          <p className="text-sm text-slate-600">Reading the voter roll…</p>
        ) : status.error ? (
          <p role="alert" className="text-sm text-rose-600">
            {status.error}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={status.data?.registered ? 'emerald' : 'slate'}
                dot
              >
                {status.data?.registered ? 'On the voter roll' : 'Not on the voter roll'}
              </Badge>
              {status.data?.registered && !status.data.revealed && (
                <Badge tone={status.data.voted ? 'indigo' : 'slate'} dot>
                  {status.data.voted
                    ? sealed
                      ? 'Sealed ballot committed'
                      : 'Ballot cast'
                    : 'No ballot yet'}
                </Badge>
              )}
              {status.data?.revealed && (
                <Badge tone="emerald" dot>
                  Ballot revealed and counted
                </Badge>
              )}
            </div>

            <ul className="flex flex-col gap-2 text-sm">
              <StatusRow
                label="Registered for this election"
                value={status.data?.registered ?? false}
              />
              <StatusRow
                label={sealed ? 'Committed a sealed ballot' : 'Cast a ballot'}
                value={status.data?.voted ?? false}
              />
              <StatusRow
                label="Revealed the ballot"
                value={status.data?.revealed ?? false}
                hint={sealed ? undefined : 'Reveal only exists for sealed ballots.'}
              />
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

function StatusRow({ label, value, hint }: { label: string; value: boolean; hint?: string }) {
  const Icon = value ? CircleCheck : CircleX;

  return (
    <li className="flex items-start gap-2">
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${value ? 'text-emerald-600' : 'text-slate-400'}`}
        aria-hidden="true"
      />
      <span className="min-w-0">
        <span className="text-slate-900">{label}</span>
        <span className="text-slate-500"> — {value ? 'yes' : 'no'}</span>
        {hint && !value && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </li>
  );
}
