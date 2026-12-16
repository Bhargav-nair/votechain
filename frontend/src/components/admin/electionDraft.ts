import {
  MAX_CANDIDATES,
  MAX_CANDIDATE_INFO_BYTES,
  MAX_CANDIDATE_NAME_BYTES,
  MAX_DESCRIPTION_BYTES,
  MAX_TITLE_BYTES,
  MAX_VOTERS_PER_BATCH,
} from '@/lib/config';
import { hasScheduleErrors, validateSchedule, type ScheduleErrors } from '@/lib/schedule';
import { BallotMode } from '@/types/votechain';

export interface CandidateDraft {
  /** Stable React key; never sent to the chain. */
  key: string;
  name: string;
  info: string;
}

export interface ElectionDraft {
  title: string;
  description: string;
  ballotMode: BallotMode;
  /** datetime-local values in the browser's local time. */
  startTime: string;
  endTime: string;
  revealEndTime: string;
  candidates: CandidateDraft[];
  voterText: string;
}

export interface DetailsErrors {
  title?: string;
  description?: string;
}

export interface CandidateRowErrors {
  name?: string;
  info?: string;
}

let candidateSequence = 0;

export function newCandidateRow(name = '', info = ''): CandidateDraft {
  candidateSequence += 1;
  return { key: `candidate-${candidateSequence}`, name, info };
}

export function emptyDraft(): ElectionDraft {
  return {
    title: '',
    description: '',
    ballotMode: BallotMode.Open,
    startTime: '',
    endTime: '',
    revealEndTime: '',
    candidates: [newCandidateRow(), newCandidateRow()],
    voterText: '',
  };
}

export function draftFromVoters(existing: string[]): string {
  return existing.join('\n');
}

/** UTF-8 byte length, which is what the contract's string limits count. */
export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function validateDetails(draft: ElectionDraft): DetailsErrors {
  const errors: DetailsErrors = {};
  const title = draft.title.trim();
  const description = draft.description.trim();

  if (!title) {
    errors.title = 'Give the election a title.';
  } else if (byteLength(title) > MAX_TITLE_BYTES) {
    errors.title = `Titles are limited to ${MAX_TITLE_BYTES} bytes.`;
  }

  if (byteLength(description) > MAX_DESCRIPTION_BYTES) {
    errors.description = `Descriptions are limited to ${MAX_DESCRIPTION_BYTES} bytes.`;
  }

  return errors;
}

export function validateCandidates(rows: CandidateDraft[]): CandidateRowErrors[] {
  const firstIndexByName = new Map<string, number>();

  return rows.map((row, index) => {
    const errors: CandidateRowErrors = {};
    const name = row.name.trim();

    if (!name) {
      errors.name = 'Add a name.';
    } else if (byteLength(name) > MAX_CANDIDATE_NAME_BYTES) {
      errors.name = `Names are limited to ${MAX_CANDIDATE_NAME_BYTES} bytes.`;
    } else {
      const identity = name.toLowerCase();
      const first = firstIndexByName.get(identity);
      if (first !== undefined) {
        errors.name = `Same name as candidate ${first + 1}.`;
      } else {
        firstIndexByName.set(identity, index);
      }
    }

    if (byteLength(row.info.trim()) > MAX_CANDIDATE_INFO_BYTES) {
      errors.info = `Details are limited to ${MAX_CANDIDATE_INFO_BYTES} bytes.`;
    }

    return errors;
  });
}

export function candidateRowsValid(errors: CandidateRowErrors[]): boolean {
  return errors.every((row) => !row.name && !row.info);
}

/** Overall message for the Candidates step, or null when the list can be submitted. */
export function candidatesProblem(rows: CandidateDraft[]): string | null {
  const filled = rows.filter((row) => row.name.trim().length > 0);
  if (filled.length < 2) return 'An election needs at least 2 candidates before voting can open.';
  if (rows.length > MAX_CANDIDATES)
    return `An election can hold at most ${MAX_CANDIDATES} candidates.`;
  return null;
}

export interface DraftValidation {
  details: DetailsErrors;
  schedule: ScheduleErrors;
  candidateErrors: CandidateRowErrors[];
  candidatesProblem: string | null;
  stepValid: boolean[];
}

export function validateDraft(draft: ElectionDraft, nowMs: number): DraftValidation {
  const details = validateDetails(draft);
  const schedule = validateSchedule(draft, draft.ballotMode, nowMs);
  const candidateErrors = validateCandidates(draft.candidates);
  const problem = candidatesProblem(draft.candidates);

  const stepValid = [
    !details.title && !details.description,
    !hasScheduleErrors(schedule),
    problem === null && candidateRowsValid(candidateErrors),
    true, // Voters are optional at creation.
    true,
  ];

  return {
    details,
    schedule,
    candidateErrors,
    candidatesProblem: problem,
    stepValid,
  };
}

/** Splits a voter list into the 200-address batches the contract accepts per transaction. */
export function planVoterBatches(voters: string[]): string[][] {
  const batches: string[][] = [];
  for (let index = 0; index < voters.length; index += MAX_VOTERS_PER_BATCH) {
    batches.push(voters.slice(index, index + MAX_VOTERS_PER_BATCH));
  }
  return batches;
}

/** 1 createElection + 1 addCandidates + one registerVoters per batch. */
export function transactionCount(voterCount: number): number {
  return 2 + Math.ceil(voterCount / MAX_VOTERS_PER_BATCH);
}
