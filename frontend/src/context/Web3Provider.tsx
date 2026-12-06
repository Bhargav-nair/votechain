'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { BrowserProvider, type JsonRpcSigner } from 'ethers';
import { CHAINS, getDefaultChainId, isSupportedChain, type SupportedChainId } from '@/lib/chains';
import { IS_DEPLOYED } from '@/lib/config';
import { isUserRejection, parseContractError } from '@/lib/errors';

interface Web3ContextValue {
  /** Connected account, or null. */
  account: string | null;
  /** Chain the wallet is on, or null when no wallet is connected. */
  chainId: number | null;
  /** Chain used for reads: the wallet chain when supported, otherwise the default chain. */
  readChainId: SupportedChainId;
  provider: BrowserProvider | null;
  signer: JsonRpcSigner | null;
  isConnected: boolean;
  isConnecting: boolean;
  /** False while the provider is still deciding whether a session already exists. */
  isReady: boolean;
  hasWallet: boolean;
  isSupportedNetwork: boolean;
  hasContract: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchNetwork: (target: SupportedChainId) => Promise<void>;
  /** Bumps whenever the account or chain changes, so hooks can refetch. */
  refreshKey: number;
}

const Web3Context = createContext<Web3ContextValue | null>(null);

function normaliseChainId(value: unknown): number | null {
  if (typeof value === 'string') return Number.parseInt(value, 16);
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return null;
}

export function Web3Provider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [signer, setSigner] = useState<JsonRpcSigner | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [hasWallet, setHasWallet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const bump = useCallback(() => setRefreshKey((key) => key + 1), []);

  const clearSession = useCallback(() => {
    setAccount(null);
    setSigner(null);
    bump();
  }, [bump]);

  /** Rebuilds provider, signer, account and chain from the injected wallet. */
  const syncSession = useCallback(
    async (requestAccounts: boolean) => {
      if (typeof window === 'undefined' || !window.ethereum) {
        setHasWallet(false);
        setIsReady(true);
        return;
      }

      setHasWallet(true);
      const injected = window.ethereum;
      const browserProvider = new BrowserProvider(injected);
      setProvider(browserProvider);

      const accounts = (await injected.request({
        method: requestAccounts ? 'eth_requestAccounts' : 'eth_accounts',
      })) as string[];

      const network = await browserProvider.getNetwork();
      setChainId(Number(network.chainId));

      if (!accounts || accounts.length === 0) {
        clearSession();
        setIsReady(true);
        return;
      }

      const nextSigner = await browserProvider.getSigner();
      setAccount(await nextSigner.getAddress());
      setSigner(nextSigner);
      setIsReady(true);
      bump();
    },
    [bump, clearSession],
  );

  // Silent reconnect on first render.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        if (!cancelled) await syncSession(false);
      } catch {
        if (!cancelled) setIsReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncSession]);

  // Wallet events.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.ethereum?.on) return;
    const injected = window.ethereum;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = (args[0] ?? []) as string[];
      if (accounts.length === 0) {
        clearSession();
        return;
      }
      void syncSession(false).catch(() => clearSession());
    };

    const handleChainChanged = (...args: unknown[]) => {
      const next = normaliseChainId(args[0]);
      setChainId(next);
      setError(null);
      void syncSession(false).catch(() => clearSession());
    };

    const handleDisconnect = () => clearSession();

    injected.on?.('accountsChanged', handleAccountsChanged);
    injected.on?.('chainChanged', handleChainChanged);
    injected.on?.('disconnect', handleDisconnect);

    return () => {
      injected.removeListener?.('accountsChanged', handleAccountsChanged);
      injected.removeListener?.('chainChanged', handleChainChanged);
      injected.removeListener?.('disconnect', handleDisconnect);
    };
  }, [clearSession, syncSession]);

  const connect = useCallback(async () => {
    setError(null);

    if (typeof window === 'undefined' || !window.ethereum) {
      setError('MetaMask was not detected. Install it, then reload this page.');
      return;
    }

    setIsConnecting(true);
    try {
      await syncSession(true);
    } catch (err) {
      setError(isUserRejection(err) ? 'Connection request rejected.' : parseContractError(err));
    } finally {
      setIsConnecting(false);
    }
  }, [syncSession]);

  /** Clears the app session. The wallet keeps its own permission; this is a local sign-out. */
  const disconnect = useCallback(() => {
    clearSession();
    setError(null);
  }, [clearSession]);

  const switchNetwork = useCallback(async (target: SupportedChainId) => {
    if (typeof window === 'undefined' || !window.ethereum) {
      setError('MetaMask was not detected.');
      return;
    }

    const info = CHAINS[target];
    setError(null);

    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: info.hexId }],
      });
    } catch (err) {
      const code = (err as { code?: number; error?: { code?: number } })?.code;
      const nestedCode = (err as { error?: { code?: number } })?.error?.code;
      const unknownChain = code === 4902 || nestedCode === 4902;

      if (!unknownChain) {
        setError(isUserRejection(err) ? 'Network switch rejected.' : parseContractError(err));
        return;
      }

      // The wallet does not know this chain yet: add it, then it becomes active.
      try {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: info.hexId,
              chainName: info.name,
              rpcUrls: [info.rpcUrl],
              nativeCurrency: info.currency,
              blockExplorerUrls: info.explorerUrl ? [info.explorerUrl] : [],
            },
          ],
        });
      } catch (addError) {
        setError(
          isUserRejection(addError) ? 'Network switch rejected.' : parseContractError(addError),
        );
      }
    }
  }, []);

  const isSupportedNetwork = isSupportedChain(chainId);
  const readChainId: SupportedChainId = isSupportedChain(chainId) ? chainId : getDefaultChainId();

  const value = useMemo<Web3ContextValue>(
    () => ({
      account,
      chainId,
      readChainId,
      provider,
      signer,
      isConnected: account !== null,
      isConnecting,
      isReady,
      hasWallet,
      isSupportedNetwork,
      hasContract: IS_DEPLOYED,
      error,
      connect,
      disconnect,
      switchNetwork,
      refreshKey,
    }),
    [
      account,
      chainId,
      readChainId,
      provider,
      signer,
      isConnecting,
      isReady,
      hasWallet,
      isSupportedNetwork,
      error,
      connect,
      disconnect,
      switchNetwork,
      refreshKey,
    ],
  );

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3(): Web3ContextValue {
  const context = useContext(Web3Context);
  if (!context) throw new Error('useWeb3 must be used inside <Web3Provider>.');
  return context;
}
