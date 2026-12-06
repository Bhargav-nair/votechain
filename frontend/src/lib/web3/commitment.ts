import { AbiCoder, getAddress, hexlify, isHexString, keccak256 } from 'ethers';
import { CHAIN_ID, CONTRACT_ADDRESS } from '@/lib/config';

export interface VoteReceipt {
  electionId: string;
  candidateId: string;
  salt: string;
  voter: string;
  commitment: string;
  chainId: number;
  contract: string;
}

/** 32 cryptographically random bytes as a 0x hex string. */
export function generateSalt(): string {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.getRandomValues) {
    throw new Error('Secure random numbers are not available in this browser.');
  }
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return hexlify(bytes);
}

/** Must stay identical to the contract: keccak256(abi.encode(electionId, candidateId, salt, voter)). */
export function computeCommitment(
  electionId: bigint | number | string,
  candidateId: bigint | number | string,
  salt: string,
  voter: string,
): string {
  if (!isHexString(salt, 32)) throw new Error('Salt must be a 32-byte hex string.');
  const encoded = AbiCoder.defaultAbiCoder().encode(
    ['uint256', 'uint256', 'bytes32', 'address'],
    [BigInt(electionId), BigInt(candidateId), salt, getAddress(voter)],
  );
  return keccak256(encoded);
}

export function receiptKey(
  chainId: number,
  contract: string,
  account: string,
  electionId: bigint | number | string,
): string {
  return `votechain:receipt:${chainId}:${contract.toLowerCase()}:${account.toLowerCase()}:${String(electionId)}`;
}

export function saveReceipt(receipt: VoteReceipt): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      receiptKey(receipt.chainId, receipt.contract, receipt.voter, receipt.electionId),
      JSON.stringify(receipt),
    );
  } catch {
    // Storage full or blocked (private mode). The downloadable receipt is the fallback.
  }
}

export function loadReceipt(
  chainId: number,
  contract: string,
  account: string,
  electionId: bigint | number | string,
): VoteReceipt | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(receiptKey(chainId, contract, account, electionId));
    if (!raw) return null;
    return normaliseReceipt(JSON.parse(raw) as unknown);
  } catch {
    // Missing, unreadable or corrupted receipt: treat as absent and let the user upload one.
    return null;
  }
}

export function clearReceipt(
  chainId: number,
  contract: string,
  account: string,
  electionId: bigint | number | string,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(receiptKey(chainId, contract, account, electionId));
  } catch {
    // Nothing to do if storage is unavailable.
  }
}

export function downloadReceipt(receipt: VoteReceipt): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `votechain-receipt-election-${receipt.electionId}-${receipt.voter.slice(0, 8)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function asIdString(value: unknown, label: string): string {
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return String(value);
  throw new Error(`Receipt field "${label}" is missing or is not a whole number.`);
}

function normaliseReceipt(input: unknown): VoteReceipt {
  const electionId = asIdString(field(input, 'electionId'), 'electionId');
  const candidateId = asIdString(field(input, 'candidateId'), 'candidateId');

  const salt = field(input, 'salt');
  if (typeof salt !== 'string' || !isHexString(salt, 32)) {
    throw new Error('Receipt field "salt" must be a 32-byte hex string.');
  }

  const voterRaw = field(input, 'voter');
  if (typeof voterRaw !== 'string') throw new Error('Receipt field "voter" is missing.');
  const voter = getAddress(voterRaw);

  const contractRaw = field(input, 'contract');
  const contract =
    typeof contractRaw === 'string' && contractRaw.length > 0
      ? getAddress(contractRaw)
      : CONTRACT_ADDRESS
        ? getAddress(CONTRACT_ADDRESS)
        : '';
  if (!contract) throw new Error('Receipt field "contract" is missing.');

  const chainIdRaw = field(input, 'chainId');
  const chainId = typeof chainIdRaw === 'number' ? chainIdRaw : Number(chainIdRaw ?? CHAIN_ID);
  if (!Number.isInteger(chainId)) throw new Error('Receipt field "chainId" is not a number.');

  const commitment = computeCommitment(electionId, candidateId, salt, voter);
  const stored = field(input, 'commitment');
  if (typeof stored === 'string' && stored.toLowerCase() !== commitment.toLowerCase()) {
    throw new Error('This receipt is corrupted: its commitment does not match its own contents.');
  }

  return { electionId, candidateId, salt, voter, commitment, chainId, contract };
}

/** Reads and validates an uploaded receipt file. Throws an Error with a readable message. */
export async function parseReceiptFile(input: File | string): Promise<VoteReceipt> {
  let text: string;
  if (typeof input === 'string') {
    text = input;
  } else {
    if (input.size > 64 * 1024) throw new Error('That file is too large to be a vote receipt.');
    text = await input.text();
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  return normaliseReceipt(json);
}
