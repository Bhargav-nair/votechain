'use client';

import { useState, type ReactNode } from 'react';
import { Lock, PlugZap, ShieldAlert } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { NoMetaMaskNotice } from '@/components/layout/NoMetaMaskNotice';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useWallet } from '@/context/WalletContext';
import { CHAIN_NAME, IS_DEPLOYED } from '@/lib/config';

/**
 * Gate for every admin route: contract deployed, wallet installed and connected, on the right
 * network, and holding ELECTION_ADMIN_ROLE or DEFAULT_ADMIN_ROLE.
 */
export function AdminGuard({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  const toast = useToast();
  const [pending, setPending] = useState<'connect' | 'network' | null>(null);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;

  if (wallet.isInitialising) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (!wallet.hasMetaMask) {
    return <NoMetaMaskNotice audience="admin" />;
  }

  const connect = async () => {
    setPending('connect');
    try {
      await wallet.connect();
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Could not connect',
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setPending(null);
    }
  };

  const switchNetwork = async () => {
    setPending('network');
    try {
      await wallet.switchNetwork();
    } catch (error) {
      toast.show({
        tone: 'error',
        title: 'Could not switch network',
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setPending(null);
    }
  };

  if (!wallet.isConnected) {
    return (
      <EmptyState
        icon={<PlugZap className="h-6 w-6" aria-hidden="true" />}
        title="Connect your wallet"
        description="Connect the wallet that created elections or holds the Election Admin role."
        action={
          <Button onClick={() => void connect()} loading={pending === 'connect'}>
            Connect wallet
          </Button>
        }
      />
    );
  }

  if (!wallet.isCorrectNetwork) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
        title="Wrong network"
        description={`Administration runs on ${CHAIN_NAME}. Switch your wallet to continue; browsing stays available on the current network.`}
        action={
          <Button
            variant="secondary"
            onClick={() => void switchNetwork()}
            loading={pending === 'network'}
          >
            Switch to {CHAIN_NAME}
          </Button>
        }
      />
    );
  }

  if (!wallet.isAdmin && !wallet.isDefaultAdmin) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" aria-hidden="true" />}
        title="Access restricted"
        description="This wallet does not hold ELECTION_ADMIN_ROLE or DEFAULT_ADMIN_ROLE. Ask a Default Admin to grant the role, or connect the wallet that deployed the contract."
      />
    );
  }

  return <>{children}</>;
}
