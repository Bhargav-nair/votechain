import { getAddress } from 'ethers';
import { ADD_CHAIN_PARAMS, CHAIN_ID_HEX } from '@/lib/config';
import { decodeError } from '@/lib/web3/errors';
import { getEthereum } from '@/lib/web3/provider';
import type { EthereumProvider } from '@/types/ethereum';

const CONNECTED_FLAG = 'votechain:wallet:connected';

export interface WalletSnapshot {
  account: string | null;
  chainId: number | null;
  hasMetaMask: boolean;
  /** False until the first browser check has finished. */
  isReady: boolean;
  isConnecting: boolean;
}

const SERVER_SNAPSHOT: WalletSnapshot = {
  account: null,
  chainId: null,
  hasMetaMask: false,
  isReady: false,
  isConnecting: false,
};

let snapshot: WalletSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

let initialised = false;
let ethereum: EthereumProvider | null = null;
let onAccountsChanged: ((...args: unknown[]) => void) | null = null;
let onChainChanged: ((...args: unknown[]) => void) | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function update(patch: Partial<WalletSnapshot>): void {
  const next = { ...snapshot, ...patch };
  if (
    next.account === snapshot.account &&
    next.chainId === snapshot.chainId &&
    next.hasMetaMask === snapshot.hasMetaMask &&
    next.isReady === snapshot.isReady &&
    next.isConnecting === snapshot.isConnecting
  ) {
    return;
  }
  snapshot = next;
  emit();
}

function parseChainId(value: unknown): number | null {
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 16);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return null;
}

function firstAccount(value: unknown): string | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const first: unknown = value[0];
  if (typeof first !== 'string') return null;
  try {
    return getAddress(first);
  } catch {
    return null;
  }
}

function readFlag(): boolean {
  try {
    return window.localStorage.getItem(CONNECTED_FLAG) === '1';
  } catch {
    return false;
  }
}

function writeFlag(connected: boolean): void {
  try {
    if (connected) window.localStorage.setItem(CONNECTED_FLAG, '1');
    else window.localStorage.removeItem(CONNECTED_FLAG);
  } catch {
    // Storage blocked: auto-reconnect simply will not happen next time.
  }
}

async function initialise(): Promise<void> {
  ethereum = getEthereum();
  if (!ethereum) {
    update({ hasMetaMask: false, isReady: true });
    return;
  }
  update({ hasMetaMask: true });

  onAccountsChanged = (...args: unknown[]) => {
    const next = firstAccount(args[0]);
    if (!next) writeFlag(false);
    update({ account: next });
  };
  onChainChanged = (...args: unknown[]) => {
    update({ chainId: parseChainId(args[0]) });
  };
  ethereum.on?.('accountsChanged', onAccountsChanged);
  ethereum.on?.('chainChanged', onChainChanged);

  try {
    const chain = await ethereum.request({ method: 'eth_chainId' });
    const account = readFlag()
      ? firstAccount(await ethereum.request({ method: 'eth_accounts' }))
      : null;
    update({ chainId: parseChainId(chain), account, isReady: true });
  } catch {
    // Wallet locked or unreachable: stay disconnected but mark the check as done.
    update({ isReady: true });
  }
}

export function subscribeToWallet(listener: () => void): () => void {
  listeners.add(listener);
  if (!initialised) {
    initialised = true;
    void initialise();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && ethereum) {
      if (onAccountsChanged) ethereum.removeListener?.('accountsChanged', onAccountsChanged);
      if (onChainChanged) ethereum.removeListener?.('chainChanged', onChainChanged);
      onAccountsChanged = null;
      onChainChanged = null;
      initialised = false;
    }
  };
}

export function getWalletSnapshot(): WalletSnapshot {
  return snapshot;
}

export function getWalletServerSnapshot(): WalletSnapshot {
  return SERVER_SNAPSHOT;
}

export async function connectWallet(): Promise<void> {
  const provider = getEthereum();
  if (!provider) throw new Error('MetaMask is not installed.');
  update({ isConnecting: true });
  try {
    const accounts = await provider.request({ method: 'eth_requestAccounts' });
    const account = firstAccount(accounts);
    if (!account) throw new Error('No account was returned by the wallet.');
    const chain = await provider.request({ method: 'eth_chainId' });
    writeFlag(true);
    update({ account, chainId: parseChainId(chain), isConnecting: false });
  } catch (err) {
    update({ isConnecting: false });
    throw new Error(decodeError(err));
  }
}

export function disconnectWallet(): void {
  writeFlag(false);
  update({ account: null });
}

export async function switchWalletNetwork(): Promise<void> {
  const provider = getEthereum();
  if (!provider) throw new Error('MetaMask is not installed.');
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: CHAIN_ID_HEX }],
    });
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    const nested = (err as { data?: { originalError?: { code?: unknown } } } | null)?.data
      ?.originalError?.code;
    if (code === 4902 || nested === 4902) {
      try {
        await provider.request({ method: 'wallet_addEthereumChain', params: [ADD_CHAIN_PARAMS] });
        return;
      } catch (addErr) {
        throw new Error(decodeError(addErr));
      }
    }
    throw new Error(decodeError(err));
  }
}
