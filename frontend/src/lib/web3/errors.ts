import { CHAIN_NAME } from '@/lib/config';
import { getContractInterface } from '@/lib/web3/contract';

const CUSTOM_ERROR_MESSAGES: Record<string, string> = {
  NotAuthorized: 'Your wallet is not authorised to perform this action.',
  InvalidElection: 'That election does not exist.',
  WrongPhase: 'This action is not allowed in the current phase of the election.',
  NotRegistered: 'Your wallet is not on the registered voter list for this election.',
  AlreadyVoted: 'This wallet has already voted in this election.',
  InvalidCandidate: 'That candidate does not exist in this election.',
  InvalidTimes: 'The election times are invalid. Check the start, end and reveal windows.',
  InvalidCommitment: 'The revealed choice does not match your sealed commitment.',
  AlreadyRevealed: 'You have already revealed your vote in this election.',
  NotCommitted: 'No sealed vote was committed from this wallet for this election.',
  ElectionNotReady: 'The election is not ready. Candidates and voters must be set up first.',
  LimitExceeded: 'A contract limit was exceeded (max 20 candidates, max 200 addresses per batch).',
  ResultsNotAvailable: 'Results are not available until the election has ended.',
  WrongBallotMode: 'That action does not match the ballot mode of this election.',
  EmptyInput: 'A required input was empty.',
  AccessControlUnauthorizedAccount: 'Your wallet does not have the role required for this action.',
  AccessControlBadConfirmation: 'The confirmation address did not match the connected wallet.',
};

function prop(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Walks the places ethers, MetaMask and RPC nodes hide revert data. */
function findRevertData(err: unknown): string | null {
  const candidates: unknown[] = [
    prop(err, 'data'),
    prop(prop(err, 'error'), 'data'),
    prop(prop(prop(err, 'error'), 'data'), 'data'),
    prop(prop(err, 'info'), 'data'),
    prop(prop(prop(err, 'info'), 'error'), 'data'),
  ];
  for (const candidate of candidates) {
    const text = asString(candidate);
    if (text && text.startsWith('0x') && text.length >= 10) return text;
  }
  return null;
}

function findErrorName(err: unknown): string | null {
  const revertName = asString(prop(prop(err, 'revert'), 'name'));
  if (revertName) return revertName;

  const data = findRevertData(err);
  if (!data) return null;
  try {
    const parsed = getContractInterface().parseError(data);
    return parsed ? parsed.name : null;
  } catch {
    // Unknown selector or an ABI that has not been written by deploy.ts yet.
    return null;
  }
}

function collectMessages(err: unknown): string {
  return [
    asString(prop(err, 'shortMessage')),
    asString(prop(err, 'message')),
    asString(prop(err, 'reason')),
    asString(prop(prop(err, 'error'), 'message')),
    asString(prop(prop(prop(err, 'info'), 'error'), 'message')),
  ]
    .filter((value): value is string => value !== null)
    .join(' | ')
    .toLowerCase();
}

/** True when the error represents an expected VoteChain contract custom error revert. */
export function isInvalidElectionError(err: unknown): boolean {
  const name = findErrorName(err);
  if (name === 'InvalidElection') return true;
  // Some stripped RPC nodes drop custom error bytes and surface a bare CALL_EXCEPTION.
  return name === null && prop(err, 'code') === 'CALL_EXCEPTION';
}

/** Turns anything thrown by ethers, MetaMask or an RPC node into plain English. */
export function decodeError(err: unknown): string {
  if (err === null || err === undefined) return 'Something went wrong. Please try again.';
  if (typeof err === 'string' && err.trim().length > 0) return err.trim();

  const code = prop(err, 'code');
  const errorCode = prop(prop(err, 'error'), 'code');
  const infoCode = prop(prop(prop(err, 'info'), 'error'), 'code');
  const messages = collectMessages(err);

  if (
    code === 'ACTION_REJECTED' ||
    code === 4001 ||
    errorCode === 4001 ||
    infoCode === 4001 ||
    messages.includes('user rejected') ||
    messages.includes('user denied')
  ) {
    return 'You rejected the request in your wallet. Nothing was sent.';
  }

  const customName = findErrorName(err);
  if (customName) {
    return (
      CUSTOM_ERROR_MESSAGES[customName] ?? `The contract rejected the transaction (${customName}).`
    );
  }

  if (code === 'INSUFFICIENT_FUNDS' || messages.includes('insufficient funds')) {
    return 'Your wallet does not have enough ETH to pay for gas on this network.';
  }

  if (code === 'NONCE_EXPIRED' || messages.includes('nonce too low')) {
    return 'A transaction with this nonce was already processed. Reset the account in your wallet and try again.';
  }

  if (messages.includes('replacement transaction underpriced')) {
    return 'A transaction is already pending from this wallet. Wait for it to finish, or speed it up in your wallet.';
  }

  if (code === 'UNSUPPORTED_OPERATION' && messages.includes('unknown account')) {
    return 'Your wallet did not expose an account. Unlock MetaMask and connect again.';
  }

  if (
    code === 4902 ||
    errorCode === 4902 ||
    messages.includes('unrecognized chain') ||
    messages.includes('wrong network')
  ) {
    return `Your wallet is on the wrong network. Switch to ${CHAIN_NAME} and try again.`;
  }

  if (
    code === 'NETWORK_ERROR' ||
    code === 'SERVER_ERROR' ||
    code === 'TIMEOUT' ||
    messages.includes('could not detect network') ||
    messages.includes('failed to fetch') ||
    messages.includes('econnrefused')
  ) {
    return 'Cannot reach the network. Check that your RPC endpoint is running and reachable.';
  }

  if (code === 'CALL_EXCEPTION') {
    return 'The contract rejected this call. The election state may have changed, refresh and try again.';
  }

  const short = asString(prop(err, 'shortMessage'));
  if (short) return short;

  const message = asString(prop(err, 'message'));
  if (message) return message.length > 180 ? `${message.slice(0, 177)}...` : message;

  return 'Something went wrong. Please try again.';
}
