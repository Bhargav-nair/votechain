/**
 * Supported networks. Keep the ids in sync with contracts/hardhat.config.ts and with the
 * keys written into frontend/src/contracts/addresses.json by contracts/scripts/deploy.ts.
 */
export const LOCAL_CHAIN_ID = 31337;
export const SEPOLIA_CHAIN_ID = 11155111;

export type SupportedChainId = typeof LOCAL_CHAIN_ID | typeof SEPOLIA_CHAIN_ID;

export interface ChainInfo {
  id: SupportedChainId;
  name: string;
  shortName: string;
  rpcUrl: string;
  explorerUrl: string | null;
  currency: { name: string; symbol: string; decimals: number };
  /** Hex chainId used by wallet_switchEthereumChain. */
  hexId: string;
  isTestnet: boolean;
}

export const CHAINS: Record<SupportedChainId, ChainInfo> = {
  [LOCAL_CHAIN_ID]: {
    id: LOCAL_CHAIN_ID,
    name: 'Hardhat Local',
    shortName: 'Local',
    rpcUrl: process.env.NEXT_PUBLIC_RPC_URL_31337 ?? 'http://127.0.0.1:8545',
    explorerUrl: null,
    currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    hexId: '0x7a69',
    isTestnet: true,
  },
  [SEPOLIA_CHAIN_ID]: {
    id: SEPOLIA_CHAIN_ID,
    name: 'Sepolia Test Network',
    shortName: 'Sepolia',
    rpcUrl:
      process.env.NEXT_PUBLIC_RPC_URL_11155111 ?? 'https://ethereum-sepolia-rpc.publicnode.com',
    explorerUrl: process.env.NEXT_PUBLIC_EXPLORER_URL_11155111 ?? 'https://sepolia.etherscan.io',
    currency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
    hexId: '0xaa36a7',
    isTestnet: true,
  },
};

export const SUPPORTED_CHAIN_IDS: SupportedChainId[] = [LOCAL_CHAIN_ID, SEPOLIA_CHAIN_ID];

export function isSupportedChain(chainId: number | null | undefined): chainId is SupportedChainId {
  return chainId === LOCAL_CHAIN_ID || chainId === SEPOLIA_CHAIN_ID;
}

export function getChainInfo(chainId: number | null | undefined): ChainInfo | null {
  return isSupportedChain(chainId) ? CHAINS[chainId] : null;
}

/** Chain used for read-only browsing before a wallet is connected. */
export function getDefaultChainId(): SupportedChainId {
  const raw = Number(
    process.env.NEXT_PUBLIC_CHAIN_ID ?? process.env.NEXT_PUBLIC_DEFAULT_CHAIN_ID ?? LOCAL_CHAIN_ID,
  );
  return isSupportedChain(raw) ? raw : LOCAL_CHAIN_ID;
}

export function getTxUrl(chainId: number | null, txHash: string): string | null {
  const info = getChainInfo(chainId);
  return info?.explorerUrl ? `${info.explorerUrl}/tx/${txHash}` : null;
}

export function getAddressUrl(chainId: number | null, address: string): string | null {
  const info = getChainInfo(chainId);
  return info?.explorerUrl ? `${info.explorerUrl}/address/${address}` : null;
}
