import { Interface, type InterfaceAbi } from 'ethers';
import { VOTECHAIN_ABI } from '@/lib/config';

const iface = new Interface(VOTECHAIN_ABI as InterfaceAbi);

/** Plain-English message per contract custom error. */
const ERROR_MESSAGES: Record<string, string> = {
  NotAuthorized: 'Your wallet is not authorised for this action.',
  InvalidElection: 'That election does not exist.',
  WrongPhase: 'This action is not allowed in the current phase.',
  NotRegistered: 'Your wallet is not on the voter roll for this election.',
  AlreadyVoted: 'This wallet has already cast a ballot in this election.',
  InvalidCandidate: 'That candidate does not exist in this election.',
  InvalidTimes: 'The schedule breaks the election timing rules.',
  InvalidCommitment:
    'The reveal does not match your committed ballot. Check the saved choice and salt.',
  AlreadyRevealed: 'You have already revealed this ballot.',
  NotCommitted: 'No sealed ballot was committed from this wallet.',
  ElectionNotReady: 'This election needs at least two candidates before voting can start.',
  LimitExceeded: 'A size limit was exceeded.',
  ResultsNotAvailable: 'Results are published only after the election has ended.',
  WrongBallotMode: 'That action does not exist for this ballot mode.',
  EmptyInput: 'Required input was empty or incomplete.',
};

interface EthersLikeError {
  code?: string | number;
  shortMessage?: string;
  reason?: string;
  message?: string;
  data?: unknown;
  revert?: { name?: string } | null;
  info?: { error?: { code?: number; message?: string } };
  error?: { message?: string; data?: unknown };
}

function asError(error: unknown): EthersLikeError {
  return (error ?? {}) as EthersLikeError;
}

/** Pulls the revert data hex out of the many shapes wallets and nodes return. */
function extractRevertData(error: EthersLikeError): string | null {
  const candidates: unknown[] = [
    error.data,
    error.error?.data,
    (error.error as EthersLikeError | undefined)?.data,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.startsWith('0x') && candidate.length >= 10)
      return candidate;
    if (candidate && typeof candidate === 'object') {
      const nested = (candidate as { data?: unknown }).data;
      if (typeof nested === 'string' && nested.startsWith('0x') && nested.length >= 10)
        return nested;
    }
  }
  return null;
}

/** Custom error name, when the failure was a VoteChain revert. */
export function getCustomErrorName(error: unknown): string | null {
  const err = asError(error);
  if (err.revert?.name && ERROR_MESSAGES[err.revert.name]) return err.revert.name;

  const data = extractRevertData(err);
  if (!data) return null;
  try {
    const parsed = iface.parseError(data);
    return parsed?.name ?? null;
  } catch {
    return null;
  }
}

export function isUserRejection(error: unknown): boolean {
  const err = asError(error);
  if (err.code === 'ACTION_REJECTED') return true;
  if (err.info?.error?.code === 4001) return true;
  const text = `${err.shortMessage ?? ''} ${err.message ?? ''}`.toLowerCase();
  return text.includes('user rejected') || text.includes('user denied');
}

/**
 * Turns any wallet, provider or contract failure into one sentence a voter can act on.
 */
export function parseContractError(error: unknown): string {
  if (isUserRejection(error)) return 'Transaction rejected in your wallet.';

  const name = getCustomErrorName(error);
  if (name) return ERROR_MESSAGES[name] ?? `Transaction reverted: ${name}.`;

  const err = asError(error);

  if (err.code === 'INSUFFICIENT_FUNDS')
    return 'This wallet does not have enough ETH to pay for gas.';
  if (err.code === 'NETWORK_ERROR')
    return 'Could not reach the network. Check your RPC connection and retry.';
  if (err.code === 'CALL_EXCEPTION')
    return 'The contract rejected this call. Refresh the page and try again.';
  if (err.code === 'UNSUPPORTED_OPERATION') return 'Your wallet does not support this operation.';

  const message = err.shortMessage ?? err.reason ?? err.message;
  if (typeof message === 'string' && message.length > 0) {
    return message.length > 180 ? `${message.slice(0, 177)}...` : message;
  }
  return 'Something went wrong. Please try again.';
}
