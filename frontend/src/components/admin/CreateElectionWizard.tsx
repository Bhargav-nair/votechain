'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ContractTransactionResponse } from 'ethers';
import { AlertTriangle, Eye, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Stepper } from '@/components/ui/Stepper';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { TxStatus } from '@/components/tx/TxStatus';
import { CandidateFieldList } from '@/components/admin/CandidateFieldList';
import { ScheduleFields } from '@/components/admin/ScheduleFields';
import { VoterImportField } from '@/components/admin/VoterImportField';
import {
  byteLength,
  emptyDraft,
  planVoterBatches,
  transactionCount,
  validateDraft,
  type CandidateDraft,
  type ElectionDraft,
} from '@/components/admin/electionDraft';
import { useNow } from '@/hooks/useNow';
import { useRefresh } from '@/context/RefreshContext';
import { useWallet } from '@/context/WalletContext';
import { getWriteContract } from '@/lib/web3/contract';
import { decodeError } from '@/lib/web3/errors';
import { readElectionCreatedId } from '@/lib/web3/events';
import { formatDateTime } from '@/lib/format';
import { revealEndTimeFor, toUnixSeconds } from '@/lib/schedule';
import { parseVoterInput } from '@/lib/voterImport';
import {
  CHAIN_NAME,
  MAX_CANDIDATES,
  MAX_DESCRIPTION_BYTES,
  MAX_TITLE_BYTES,
  MAX_VOTERS_PER_BATCH,
} from '@/lib/config';
import { BallotMode, type TxState } from '@/types/votechain';
import { cn } from '@/lib/cn';

const STEPS = [
  { label: 'Details', description: 'Title, text and mode' },
  { label: 'Schedule', description: 'When voting runs' },
  { label: 'Candidates', description: 'Who can be chosen' },
  { label: 'Voters', description: 'Approved wallets' },
  { label: 'Review', description: 'Confirm and submit' },
];

const MODES = [
  {
    value: BallotMode.Open,
    label: 'Open ballot',
    icon: Eye,
    description:
      'Each vote is a public transaction. Choices and running tallies are readable on-chain while voting is still open.',
    detail: 'Easiest to audit. No ballot secrecy.',
  },
  {
    value: BallotMode.Sealed,
    label: 'Sealed ballot',
    icon: Lock,
    description:
      'Voters commit a hash of their choice, then reveal it after voting closes. Nothing about the choice is stored until the reveal window.',
    detail: 'Needs a reveal window and a saved receipt.',
  },
];

interface FrozenPlan {
  title: string;
  description: string;
  ballotMode: BallotMode;
  startTime: bigint;
  endTime: bigint;
  revealEndTime: bigint;
  names: string[];
  infos: string[];
  voters: string[];
  batches: string[][];
}

type RunStepState = 'waiting' | 'signing' | 'mining' | 'confirmed' | 'failed';

interface RunStep {
  key: string;
  label: string;
  detail: string;
  state: RunStepState;
  hash: string | null;
  error: string | null;
}

function buildRunSteps(plan: FrozenPlan): RunStep[] {
  const steps: RunStep[] = [
    {
      key: 'create',
      label: 'Create the election',
      detail: `createElection("${plan.title}")`,
      state: 'waiting',
      hash: null,
      error: null,
    },
    {
      key: 'candidates',
      label: 'Add candidates',
      detail: `addCandidates(${plan.names.length} candidates)`,
      state: 'waiting',
      hash: null,
      error: null,
    },
  ];

  plan.batches.forEach((batch, index) => {
    steps.push({
      key: `voters-${index}`,
      label:
        plan.batches.length === 1
          ? 'Register voters'
          : `Register voters (batch ${index + 1} of ${plan.batches.length})`,
      detail: `registerVoters(${batch.length} addresses)`,
      state: 'waiting',
      hash: null,
      error: null,
    });
  });

  return steps;
}

const TX_STATE: Record<RunStepState, TxState> = {
  waiting: 'idle',
  signing: 'signing',
  mining: 'pending',
  confirmed: 'confirmed',
  failed: 'failed',
};

export function CreateElectionWizard() {
  const router = useRouter();
  const wallet = useWallet();
  const toast = useToast();
  const { bump } = useRefresh();
  const now = useNow();

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ElectionDraft>(emptyDraft);
  const [showErrors, setShowErrors] = useState(false);
  const [candidateRows, setCandidateRows] = useState<CandidateDraft[]>(draft.candidates);

  const [steps, setSteps] = useState<RunStep[]>([]);
  const [running, setRunning] = useState(false);
  const [failedIndex, setFailedIndex] = useState<number | null>(null);
  const [createdId, setCreatedId] = useState<bigint | null>(null);
  const [missingEvent, setMissingEvent] = useState(false);

  const planRef = useRef<FrozenPlan | null>(null);

  const parsedVoters = useMemo(() => parseVoterInput(draft.voterText), [draft.voterText]);
  const validation = useMemo(() => validateDraft(draft, now), [draft, now]);

  const voterBatches = planVoterBatches(parsedVoters.valid);
  const transactions = transactionCount(parsedVoters.valid.length);
  const locked = steps.length > 0;

  const update = (patch: Partial<ElectionDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const updateCandidates = (rows: CandidateDraft[]) => {
    setCandidateRows(rows);
    update({ candidates: rows });
  };

  const goNext = () => {
    if (!validation.stepValid[step]) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setShowErrors(false);
    setStep((current) => Math.max(current - 1, 0));
  };

  const updateStep = (index: number, patch: Partial<RunStep>) => {
    setSteps((current) =>
      current.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)),
    );
  };

  const runPlan = async (plan: FrozenPlan, fromIndex: number) => {
    if (!wallet.isConnected) {
      toast.show({ tone: 'error', title: 'Connect your wallet first' });
      return;
    }
    if (!wallet.isCorrectNetwork) {
      toast.show({ tone: 'error', title: `Switch your wallet to ${CHAIN_NAME} first` });
      return;
    }

    const planSteps = buildRunSteps(plan).map((entry, index) =>
      index < fromIndex ? { ...entry, state: 'confirmed' as RunStepState } : entry,
    );

    setSteps(planSteps);
    setFailedIndex(null);
    setMissingEvent(false);
    setRunning(true);

    let electionId = createdId;

    try {
      const signer = await wallet.getSigner();
      const contract = getWriteContract(signer);

      for (let index = fromIndex; index < planSteps.length; index += 1) {
        try {
          updateStep(index, { state: 'signing', error: null });

          let response: ContractTransactionResponse;

          if (index === 0) {
            response = await contract.createElection(
              plan.title,
              plan.description,
              plan.startTime,
              plan.endTime,
              plan.revealEndTime,
              BigInt(plan.ballotMode),
            );
          } else if (index === 1) {
            if (electionId === null) throw new Error('The election id is not known yet.');
            response = await contract.addCandidates(electionId, plan.names, plan.infos);
          } else {
            const batch = plan.batches[index - 2];
            if (electionId === null) throw new Error('The election id is not known yet.');
            if (!batch) throw new Error('This voter batch is missing from the plan.');
            response = await contract.registerVoters(electionId, batch);
          }

          updateStep(index, { state: 'mining', hash: response.hash });

          const receipt = await response.wait(1);
          if (!receipt || receipt.status !== 1) {
            throw new Error('The transaction was mined but reverted.');
          }

          if (index === 0) {
            // The id always comes from the ElectionCreated event, never from electionCount.
            const id = readElectionCreatedId(receipt);
            updateStep(index, { state: 'confirmed' });

            if (id === null) {
              setMissingEvent(true);
              setRunning(false);
              bump();
              return;
            }

            electionId = id;
            setCreatedId(id);
            continue;
          }

          updateStep(index, { state: 'confirmed' });
        } catch (error) {
          updateStep(index, { state: 'failed', error: decodeError(error) });
          setFailedIndex(index);
          setRunning(false);
          bump();
          return;
        }
      }

      setRunning(false);
      bump();

      if (electionId === null) {
        setMissingEvent(true);
        return;
      }

      toast.show({
        tone: 'success',
        title: 'Election created',
        description: `Election #${electionId} is ready for its Setup checks.`,
      });
      router.push(`/admin/elections/${electionId}`);
    } catch (error) {
      setRunning(false);
      toast.show({
        tone: 'error',
        title: 'Could not start the sequence',
        description: decodeError(error),
      });
    }
  };

  const submit = () => {
    if (planRef.current) {
      void runPlan(planRef.current, failedIndex ?? 0);
      return;
    }

    const plan: FrozenPlan = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      ballotMode: draft.ballotMode,
      startTime: toUnixSeconds(draft.startTime) ?? 0n,
      endTime: toUnixSeconds(draft.endTime) ?? 0n,
      revealEndTime: revealEndTimeFor(draft.ballotMode, draft.revealEndTime),
      names: draft.candidates.map((row) => row.name.trim()),
      infos: draft.candidates.map((row) => row.info.trim()),
      voters: parsedVoters.valid,
      batches: planVoterBatches(parsedVoters.valid),
    };

    planRef.current = plan;
    void runPlan(plan, 0);
  };

  const editAgain = () => {
    planRef.current = null;
    setSteps([]);
    setFailedIndex(null);
    setCreatedId(null);
    setMissingEvent(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Create an election
        </h1>
        <p className="text-slate-600">
          Five steps, then {transactions} transaction{transactions === 1 ? '' : 's'} on {CHAIN_NAME}
          . Every step has to be confirmed before voting opens.
        </p>
      </header>

      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      <Card>
        <CardHeader title={STEPS[step]?.label ?? 'Review'} description={STEPS[step]?.description} />

        {step === 0 && (
          <DetailsStep
            draft={draft}
            onChange={update}
            errors={validation.details}
            showErrors={showErrors}
            disabled={locked}
          />
        )}

        {step === 1 && (
          <ScheduleFields
            value={draft}
            onChange={(value) => update(value)}
            errors={validation.schedule}
            showErrors={showErrors}
            ballotMode={draft.ballotMode}
            disabled={locked}
          />
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600">
              Add between 2 and {MAX_CANDIDATES} candidates. Names must be unique and are limited to
              64 bytes; the details line is optional and limited to 200 bytes.
            </p>
            <CandidateFieldList
              rows={candidateRows}
              onChange={updateCandidates}
              errors={validation.candidateErrors}
              showErrors={showErrors}
              maxRows={MAX_CANDIDATES}
              minRows={2}
              disabled={locked}
            />
            {validation.candidatesProblem && (
              <p className="text-sm text-rose-600">{validation.candidatesProblem}</p>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600">
              Approved wallets vote in this election. Identity is checked off-chain; the contract
              only stores the addresses you register here.
            </p>
            <VoterImportField
              value={draft.voterText}
              onChange={(value) => update({ voterText: value })}
              disabled={locked}
            />
            {parsedVoters.valid.length === 0 ? (
              <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  No voters yet. You can create the election now and add voters from its admin page
                  while it is still in Setup, but nobody can vote until the roll is filled.
                </span>
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                {parsedVoters.valid.length} address
                {parsedVoters.valid.length === 1 ? '' : 'es'} will be registered in{' '}
                {voterBatches.length} transaction{voterBatches.length === 1 ? '' : 's'} of up to{' '}
                {MAX_VOTERS_PER_BATCH}.
              </p>
            )}
          </div>
        )}

        {step === 4 && (
          <ReviewStep
            draft={draft}
            voters={parsedVoters.valid}
            batches={voterBatches.length}
            transactions={transactions}
            steps={steps}
            running={running}
            failedIndex={failedIndex}
            createdId={createdId}
            missingEvent={missingEvent}
            onRetry={() => submit()}
            onEdit={editAgain}
          />
        )}
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="secondary"
          onClick={goBack}
          disabled={step === 0 || locked}
          className="sm:w-auto"
        >
          Back
        </Button>

        <div className="flex flex-col gap-2 sm:items-end">
          {step < STEPS.length - 1 ? (
            <Button onClick={goNext} disabled={locked}>
              Continue
            </Button>
          ) : (
            <Button
              onClick={submit}
              loading={running}
              disabled={running || (locked && failedIndex === null)}
              leftIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            >
              {failedIndex === null
                ? `Create election · ${transactions} transaction${transactions === 1 ? '' : 's'}`
                : 'Retry from the failed step'}
            </Button>
          )}
          {step === STEPS.length - 1 && failedIndex === null && (
            <p className="text-xs text-slate-500 sm:text-right">
              You will sign {transactions} transaction{transactions === 1 ? '' : 's'} in MetaMask,
              one after another.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailsStep({
  draft,
  onChange,
  errors,
  showErrors,
  disabled,
}: {
  draft: ElectionDraft;
  onChange: (patch: Partial<ElectionDraft>) => void;
  errors: { title?: string; description?: string };
  showErrors: boolean;
  disabled: boolean;
}) {
  const titleBytes = byteLength(draft.title);
  const descriptionBytes = byteLength(draft.description);

  return (
    <div className="flex flex-col gap-5">
      <Input
        label="Title"
        value={draft.title}
        disabled={disabled}
        error={showErrors ? errors.title : undefined}
        hint={`${titleBytes} / ${MAX_TITLE_BYTES} bytes`}
        placeholder="Student Council President 2026"
        onChange={(event) => onChange({ title: event.target.value })}
      />

      <Textarea
        label="Description"
        rows={4}
        value={draft.description}
        disabled={disabled}
        error={showErrors ? errors.description : undefined}
        hint={`${descriptionBytes} / ${MAX_DESCRIPTION_BYTES} bytes. Optional.`}
        placeholder="What this election decides, who may vote, and how the result is announced."
        onChange={(event) => onChange({ description: event.target.value })}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-slate-900">Ballot mode</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODES.map((mode) => {
            const Icon = mode.icon;
            const selected = draft.ballotMode === mode.value;

            return (
              <label key={mode.value} className="relative block">
                <input
                  type="radio"
                  name="ballot-mode"
                  value={mode.value}
                  className="peer sr-only"
                  checked={selected}
                  disabled={disabled}
                  onChange={() => onChange({ ballotMode: mode.value })}
                />
                <span
                  className={cn(
                    'flex h-full flex-col rounded-xl border p-4 transition-colors',
                    'peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600 peer-focus-visible:ring-offset-2',
                    selected
                      ? 'border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300',
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Icon className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                    {mode.label}
                  </span>
                  <span className="mt-2 text-sm text-slate-600">{mode.description}</span>
                  <span className="mt-3 text-xs text-slate-500">{mode.detail}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

function ReviewStep({
  draft,
  voters,
  batches,
  transactions,
  steps,
  running,
  failedIndex,
  createdId,
  missingEvent,
  onRetry,
  onEdit,
}: {
  draft: ElectionDraft;
  voters: string[];
  batches: number;
  transactions: number;
  steps: RunStep[];
  running: boolean;
  failedIndex: number | null;
  createdId: bigint | null;
  missingEvent: boolean;
  onRetry: () => void;
  onEdit: () => void;
}) {
  const sealed = draft.ballotMode === BallotMode.Sealed;
  const start = toUnixSeconds(draft.startTime);

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-3 sm:grid-cols-2">
        <SummaryRow label="Title" value={draft.title.trim() || '—'} />
        <SummaryRow label="Ballot mode" value={sealed ? 'Sealed (commit-reveal)' : 'Open'} />
        <SummaryRow
          label="Voting opens"
          value={draft.startTime ? formatDateTime(start ?? 0n) : '—'}
        />
        <SummaryRow
          label="Voting closes"
          value={draft.endTime ? formatDateTime(toUnixSeconds(draft.endTime) ?? 0n) : '—'}
        />
        {sealed && (
          <SummaryRow
            label="Reveal closes"
            value={
              draft.revealEndTime ? formatDateTime(toUnixSeconds(draft.revealEndTime) ?? 0n) : '—'
            }
          />
        )}
        <SummaryRow label="Candidates" value={String(draft.candidates.length)} />
        <SummaryRow label="Registered voters" value={String(voters.length)} />
      </dl>

      {draft.description.trim() && (
        <div>
          <p className="text-sm font-medium text-slate-900">Description</p>
          <p className="mt-1 text-sm whitespace-pre-wrap text-slate-600">
            {draft.description.trim()}
          </p>
        </div>
      )}

      <div>
        <p className="text-sm font-medium text-slate-900">Candidates</p>
        <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {draft.candidates.map((row, index) => (
            <li key={row.key} className="flex flex-col gap-0.5 px-3 py-2">
              <span className="text-sm font-medium text-slate-900">
                #{index + 1} {row.name.trim() || '—'}
              </span>
              {row.info.trim() && <span className="text-xs text-slate-600">{row.info.trim()}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-medium text-slate-900">
          {transactions} transaction{transactions === 1 ? '' : 's'} required
        </p>
        <p className="mt-1 text-sm text-slate-600">
          1 to create the election, 1 to add {draft.candidates.length} candidates, and {batches} to
          register {voters.length} voter{voters.length === 1 ? '' : 's'} in batches of up to{' '}
          {MAX_VOTERS_PER_BATCH}.
        </p>
      </div>

      <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Every step has to finish before voting opens
          {start !== null ? ` (${formatDateTime(start)})` : ''}. The contract locks the candidate
          list and the voter roll as soon as the start time passes, so a step that is confirmed late
          reverts with WrongPhase.
        </span>
      </p>

      {missingEvent && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <p className="font-medium">
            The election was created, but its id was not in the receipt.
          </p>
          <p className="mt-1">
            Check the{' '}
            <Link href="/admin" className="underline underline-offset-2">
              admin dashboard
            </Link>{' '}
            for the new election and continue from there. Nothing was sent twice.
          </p>
        </div>
      )}

      {steps.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-900">Progress</p>
            {createdId !== null && <Badge tone="indigo">Election #{createdId.toString()}</Badge>}
          </div>

          <ol className="flex flex-col gap-3">
            {steps.map((entry) => (
              <li key={entry.key} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{entry.label}</p>
                  <p className="font-mono text-xs text-slate-500">{entry.detail}</p>
                </div>
                {entry.state === 'waiting' ? (
                  <p className="mt-1 text-xs text-slate-500">Queued</p>
                ) : (
                  <TxStatus
                    state={TX_STATE[entry.state]}
                    hash={entry.hash}
                    error={entry.error}
                    className="mt-2"
                  />
                )}
              </li>
            ))}
          </ol>

          {failedIndex !== null && !running && (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={onRetry}>Retry from this step</Button>
              {failedIndex === 0 && (
                <Button variant="secondary" onClick={onEdit}>
                  Edit the form again
                </Button>
              )}
              {failedIndex > 0 && createdId !== null && (
                <Link
                  href={`/admin/elections/${createdId}`}
                  className="text-sm font-medium text-indigo-600 underline underline-offset-2"
                >
                  Open election #{createdId.toString()}
                </Link>
              )}
            </div>
          )}

          {failedIndex !== null && failedIndex > 0 && (
            <p className="text-sm text-slate-600">
              The election already exists, so the earlier steps will not be sent again. Retrying
              continues from the failed transaction only.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}
