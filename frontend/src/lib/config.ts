import { isAddress, ZeroAddress, type InterfaceAbi } from 'ethers';
import addressesJson from '@/contracts/addresses.json';
import voteChainArtifact from '@/contracts/VoteChain.json';

export interface DeploymentEntry {
  address: string;
  deployBlock: number;
}

const DEFAULT_CHAIN_ID = 31337;
const LOCAL_RPC_URL = 'http://127.0.0.1:8545';
const SEPOLIA_FALLBACK_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';

function readChainId(raw: string | undefined): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_CHAIN_ID;
}

export const CHAIN_ID: number = readChainId(process.env.NEXT_PUBLIC_CHAIN_ID);

export const CHAIN_NAME: string =
  CHAIN_ID === 31337 ? 'Hardhat Local' : CHAIN_ID === 11155111 ? 'Sepolia' : `Chain ${CHAIN_ID}`;

export const RPC_URL: string =
  process.env.NEXT_PUBLIC_RPC_URL?.trim() ||
  (CHAIN_ID === 11155111 ? SEPOLIA_FALLBACK_RPC_URL : LOCAL_RPC_URL);

export const EXPLORER_URL: string | null =
  CHAIN_ID === 11155111 ? 'https://sepolia.etherscan.io' : null;

const deployments = addressesJson as unknown as Record<string, DeploymentEntry | undefined>;
const entry = deployments[String(CHAIN_ID)];

const abi = voteChainArtifact.abi as unknown as unknown[];

export const VOTECHAIN_ABI = abi as InterfaceAbi;

export const CONTRACT_ADDRESS: string | null =
  entry && isAddress(entry.address) && entry.address !== ZeroAddress ? entry.address : null;

export const DEPLOY_BLOCK: number =
  entry && Number.isFinite(entry.deployBlock) ? Number(entry.deployBlock) : 0;

/** False until deploy.ts has written both an address for this chain and a non-empty ABI. */
export const IS_DEPLOYED: boolean = CONTRACT_ADDRESS !== null && abi.length > 0;

export const POLL_INTERVAL_MS = 15000;
export const MAX_VOTERS_PER_BATCH = 200;
export const MAX_CANDIDATES = 20;

/** Contract-enforced input limits, mirrored for client-side validation in Part 3. */
export const MAX_TITLE_BYTES = 100;
export const MAX_DESCRIPTION_BYTES = 500;
export const MAX_CANDIDATE_NAME_BYTES = 64;
export const MAX_CANDIDATE_INFO_BYTES = 200;
export const MIN_VOTING_WINDOW_SECONDS = 300;
export const MIN_REVEAL_WINDOW_SECONDS = 300;

export const CHAIN_ID_HEX = `0x${CHAIN_ID.toString(16)}`;

/** Used by wallet_addEthereumChain when the wallet does not know this chain (error 4902). */
export const ADD_CHAIN_PARAMS = {
  chainId: CHAIN_ID_HEX,
  chainName: CHAIN_NAME,
  nativeCurrency: {
    name: CHAIN_ID === 11155111 ? 'Sepolia Ether' : 'Ether',
    symbol: 'ETH',
    decimals: 18,
  },
  rpcUrls: [RPC_URL],
  blockExplorerUrls: EXPLORER_URL ? [EXPLORER_URL] : [],
};

export const APP_NAME = 'VoteChain';
export const APP_TAGLINE = 'Decentralized and secure institutional voting';
export const PROTOTYPE_NOTICE = 'Prototype, not a certified election system';
