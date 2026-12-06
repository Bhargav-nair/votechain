export enum Phase {
  Setup = 0,
  Voting = 1,
  Reveal = 2,
  Ended = 3,
  Cancelled = 4,
}

export enum BallotMode {
  Open = 0,
  Sealed = 1,
}

export interface Election {
  id: bigint;
  title: string;
  description: string;
  startTime: bigint;
  endTime: bigint;
  revealEndTime: bigint;
  ballotMode: BallotMode;
  creator: string;
  cancelled: boolean;
  candidateCount: bigint;
  registeredVoterCount: bigint;
  totalVotes: bigint;
  totalCommits: bigint;
}

export interface Candidate {
  id: bigint;
  name: string;
  info: string;
  voteCount: bigint;
}

export interface VoterStatus {
  registered: boolean;
  /** True when the wallet has voted (Open) or committed (Sealed). */
  voted: boolean;
  revealed: boolean;
}

export interface Results {
  candidateIds: bigint[];
  voteCounts: bigint[];
  winnerIds: bigint[];
}

export type TxState = 'idle' | 'signing' | 'pending' | 'confirmed' | 'failed';

export type ActivityEventType =
  | 'ElectionCreated'
  | 'CandidateAdded'
  | 'VoterRegistered'
  | 'VoterRemoved'
  | 'ElectionUpdated'
  | 'ElectionCancelled'
  | 'VoteCast'
  | 'VoteCommitted'
  | 'VoteRevealed';

/** One decoded contract log, used by the audit trail in Part 3. */
export interface ActivityEvent {
  /** Stable unique key: `${blockNumber}-${logIndex}`. */
  key: string;
  type: ActivityEventType;
  electionId: bigint | null;
  /** Wallet the event concerns (voter or creator), when it has one. */
  actor: string | null;
  /** Candidate the event concerns, for CandidateAdded, VoteCast and VoteRevealed. */
  candidateId?: bigint | null;
  /** Human readable one-line description, ready to render. */
  summary: string;
  blockNumber: number;
  logIndex: number;
  txHash: string;
  /** Unix seconds, once the block timestamp has been resolved. */
  timestamp: number | null;
}

/** Shape returned by every data hook in src/hooks. */
export interface ReadState<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}
