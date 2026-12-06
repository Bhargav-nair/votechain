import { BrowserProvider, JsonRpcProvider } from 'ethers';
import { CHAIN_ID, CHAIN_NAME, RPC_URL } from '@/lib/config';
import type { EthereumProvider } from '@/types/ethereum';

let readProvider: JsonRpcProvider | null = null;

/** Shared read-only provider, so every view works without a wallet. */
export function getReadProvider(): JsonRpcProvider {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(
      RPC_URL,
      { chainId: CHAIN_ID, name: CHAIN_NAME },
      { staticNetwork: true },
    );
  }
  return readProvider;
}

/** The injected EIP-1193 provider, or null on the server and without a wallet. */
export function getEthereum(): EthereumProvider | null {
  if (typeof window === 'undefined') return null;
  return window.ethereum ?? null;
}

/** Wallet provider used for signing, or null when no wallet is injected. */
export function getBrowserProvider(): BrowserProvider | null {
  const ethereum = getEthereum();
  if (!ethereum) return null;
  return new BrowserProvider(ethereum, 'any');
}
