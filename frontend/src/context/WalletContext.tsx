'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { JsonRpcSigner } from 'ethers';
import { CHAIN_ID, IS_DEPLOYED } from '@/lib/config';
import { getReadContract } from '@/lib/web3/contract';
import { getBrowserProvider } from '@/lib/web3/provider';
import {
  connectWallet,
  disconnectWallet,
  getWalletServerSnapshot,
  getWalletSnapshot,
  subscribeToWallet,
  switchWalletNetwork,
} from '@/lib/web3/walletStore';

export interface WalletState {
  account: string | null;
  chainId: number | null;
  isConnected: boolean;
  isCorrectNetwork: boolean;
  hasMetaMask: boolean;
  isAdmin: boolean;
  isDefaultAdmin: boolean;
  /** True until the first browser wallet check has finished. */
  isInitialising: boolean;
  isConnecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchNetwork: () => Promise<void>;
  getSigner: () => Promise<JsonRpcSigner>;
}

interface RoleState {
  account: string | null;
  isAdmin: boolean;
  isDefaultAdmin: boolean;
}

const EMPTY_ROLES: RoleState = { account: null, isAdmin: false, isDefaultAdmin: false };

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallet = useSyncExternalStore(
    subscribeToWallet,
    getWalletSnapshot,
    getWalletServerSnapshot,
  );
  const [roles, setRoles] = useState<RoleState>(EMPTY_ROLES);
  const account = wallet.account;

  useEffect(() => {
    if (!account || !IS_DEPLOYED) return;
    let active = true;

    const load = async () => {
      try {
        const contract = getReadContract();
        const [electionRole, defaultRole] = await Promise.all([
          contract.ELECTION_ADMIN_ROLE() as Promise<string>,
          contract.DEFAULT_ADMIN_ROLE() as Promise<string>,
        ]);
        const [isAdmin, isDefaultAdmin] = await Promise.all([
          contract.hasRole(electionRole, account) as Promise<boolean>,
          contract.hasRole(defaultRole, account) as Promise<boolean>,
        ]);
        if (!active) return;
        setRoles({ account, isAdmin: Boolean(isAdmin), isDefaultAdmin: Boolean(isDefaultAdmin) });
      } catch {
        if (!active) return;
        setRoles({ account, isAdmin: false, isDefaultAdmin: false });
      }
    };
    void load();

    return () => {
      active = false;
    };
  }, [account]);

  const connect = useCallback(async () => {
    await connectWallet();
  }, []);

  const disconnect = useCallback(() => {
    disconnectWallet();
    setRoles(EMPTY_ROLES);
  }, []);

  const switchNetwork = useCallback(async () => {
    await switchWalletNetwork();
  }, []);

  const getSigner = useCallback(async () => {
    const provider = getBrowserProvider();
    if (!provider) throw new Error('MetaMask is not installed.');
    if (!account) throw new Error('Connect your wallet first.');
    return provider.getSigner(account);
  }, [account]);

  // Roles are only trusted when they belong to the currently connected account.
  const rolesMatch = roles.account !== null && roles.account === account;

  const value = useMemo<WalletState>(
    () => ({
      account,
      chainId: wallet.chainId,
      isConnected: account !== null,
      isCorrectNetwork: wallet.chainId === CHAIN_ID,
      hasMetaMask: wallet.hasMetaMask,
      isAdmin: rolesMatch && roles.isAdmin,
      isDefaultAdmin: rolesMatch && roles.isDefaultAdmin,
      isInitialising: !wallet.isReady,
      isConnecting: wallet.isConnecting,
      connect,
      disconnect,
      switchNetwork,
      getSigner,
    }),
    [
      account,
      wallet.chainId,
      wallet.hasMetaMask,
      wallet.isReady,
      wallet.isConnecting,
      rolesMatch,
      roles.isAdmin,
      roles.isDefaultAdmin,
      connect,
      disconnect,
      switchNetwork,
      getSigner,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletState {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider.');
  return ctx;
}
