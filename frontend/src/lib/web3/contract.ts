import { Contract, Interface, type ContractTransactionResponse, type Signer } from 'ethers';
import { CONTRACT_ADDRESS, VOTECHAIN_ABI } from '@/lib/config';
import { getReadProvider } from '@/lib/web3/provider';
import { BallotMode, type Candidate, type Election } from '@/types/votechain';

export interface RawElection {
  id: bigint;
  title: string;
  description: string;
  startTime: bigint;
  endTime: bigint;
  revealEndTime: bigint;
  ballotMode: bigint;
  creator: string;
  cancelled: boolean;
  candidateCount: bigint;
  registeredVoterCount: bigint;
  totalVotes: bigint;
  totalCommits: bigint;
}

export interface RawCandidate {
  id: bigint;
  name: string;
  info: string;
  voteCount: bigint;
}

let cachedInterface: Interface | null = null;

export function getContractInterface(): Interface {
  if (!cachedInterface) cachedInterface = new Interface(VOTECHAIN_ABI);
  return cachedInterface;
}

export class ContractNotDeployedError extends Error {
  constructor() {
    super('VoteChain is not deployed on this network yet.');
    this.name = 'ContractNotDeployedError';
  }
}

/** Read-only contract bound to the RPC provider. */
export function getReadContract(): VoteChainContract {
  if (!CONTRACT_ADDRESS) throw new ContractNotDeployedError();
  return new Contract(
    CONTRACT_ADDRESS,
    VOTECHAIN_ABI,
    getReadProvider(),
  ) as unknown as VoteChainContract;
}

/** Contract bound to a wallet signer, for transactions. */
export function getWriteContract(signer: Signer): VoteChainContract {
  if (!CONTRACT_ADDRESS) throw new ContractNotDeployedError();
  return new Contract(CONTRACT_ADDRESS, VOTECHAIN_ABI, signer) as unknown as VoteChainContract;
}

export function parseElection(raw: RawElection): Election {
  return {
    id: BigInt(raw.id),
    title: raw.title,
    description: raw.description,
    startTime: BigInt(raw.startTime),
    endTime: BigInt(raw.endTime),
    revealEndTime: BigInt(raw.revealEndTime),
    ballotMode: Number(raw.ballotMode) === 1 ? BallotMode.Sealed : BallotMode.Open,
    creator: raw.creator,
    cancelled: Boolean(raw.cancelled),
    candidateCount: BigInt(raw.candidateCount),
    registeredVoterCount: BigInt(raw.registeredVoterCount),
    totalVotes: BigInt(raw.totalVotes),
    totalCommits: BigInt(raw.totalCommits),
  };
}

export function parseCandidate(raw: RawCandidate): Candidate {
  return {
    id: BigInt(raw.id),
    name: raw.name,
    info: raw.info,
    voteCount: BigInt(raw.voteCount),
  };
}

/**
 * True when getElection returned a zeroed struct instead of reverting. Lets the UI treat
 * "slot does not exist" the same whether Part 1 numbers elections from 0 or from 1.
 */
export function isEmptyElection(election: Election): boolean {
  return election.title.length === 0 && election.startTime === 0n && election.endTime === 0n;
}

export interface VoteChainContract {
  electionCount: () => Promise<bigint>;
  getElection: (electionId: bigint) => Promise<RawElection>;
  getCandidates: (electionId: bigint) => Promise<RawCandidate[]>;
  getPhase: (electionId: bigint) => Promise<bigint>;
  getVoterStatus: (
    electionId: bigint,
    voter: string,
  ) => Promise<readonly [boolean, boolean, boolean]>;
  getResults: (electionId: bigint) => Promise<readonly [bigint[], bigint[], bigint[]]>;
  DEFAULT_ADMIN_ROLE: () => Promise<string>;
  ELECTION_ADMIN_ROLE: () => Promise<string>;
  hasRole: (role: string, account: string) => Promise<boolean>;
  vote: (electionId: bigint, candidateId: bigint) => Promise<ContractTransactionResponse>;
  commitVote: (electionId: bigint, commitment: string) => Promise<ContractTransactionResponse>;
  revealVote: (
    electionId: bigint,
    candidateId: bigint,
    salt: string,
  ) => Promise<ContractTransactionResponse>;
  createElection: (
    title: string,
    description: string,
    startTime: bigint,
    endTime: bigint,
    revealEndTime: bigint,
    ballotMode: bigint,
  ) => Promise<ContractTransactionResponse>;
  addCandidates: (
    electionId: bigint,
    names: string[],
    infos: string[],
  ) => Promise<ContractTransactionResponse>;
  registerVoters: (electionId: bigint, voters: string[]) => Promise<ContractTransactionResponse>;
  removeVoter: (electionId: bigint, voter: string) => Promise<ContractTransactionResponse>;
  updateElectionTimes: (
    electionId: bigint,
    startTime: bigint,
    endTime: bigint,
    revealEndTime: bigint,
  ) => Promise<ContractTransactionResponse>;
  cancelElection: (electionId: bigint) => Promise<ContractTransactionResponse>;
}

export function asVoteChainContract(contract: Contract): VoteChainContract {
  return contract as unknown as VoteChainContract;
}
