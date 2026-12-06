'use client';

import { useState, type ReactNode } from 'react';
import { CircleAlert, PlugZap, ShieldAlert, UserRoundX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { NoMetaMaskNotice } from '@/components/layout/NoMetaMaskNotice';
import { NotDeployedNotice } from '@/components/layout/NotDeployedNotice';
import { useVoterStatus } from '@/hooks/useVoterStatus';
import { useWallet } from '@/context/WalletContext';
import { CHAIN_NAME, IS_DEPLOYED } from '@/lib/config';

/**
 * Gate for the voting route: contract deployed, wallet installed and connected, on the right
 * network, and on the approved voter list of this election.
 *
 * This is a user-interface gate only. The rule that decides who may vote lives in the
 * contract, which rejects `vote` and `commitVote` from any wallet that is not registered,
 * whatever route it came through.
 */
export function VoterGuard({
  electionId,
  children,
}: {
  electionId: bigint;
  children: ReactNode;
}) {
  const wallet = useWallet();
  const toast = useToast();
  const status = useVoterStatus(electionId, wallet.account);
  const [pending, setPending] = useState<'connect' | 'network' | null>(null);

  if (!IS_DEPLOYED) return <NotDeployedNotice />;

  if (wallet.isInitialising) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (!wallet.hasMetaMask) {
    return <NoMetaMaskNotice />;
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
        description="Connect the wallet that was registered for this election to open the ballot."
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
        description={`Votes are recorded on ${CHAIN_NAME}. Switch your wallet to this network to vote.`}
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

  if (status.isLoading && !status.data) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  if (status.error && !status.data) {
    return (
      <EmptyState
        tone="error"
        icon={<CircleAlert className="h-6 w-6" aria-hidden="true" />}
        title="Could not check your eligibility"
        description={status.error}
        action={
          <Button variant="secondary" onClick={status.refetch}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!status.data?.registered) {
    return (
      <EmptyState
        icon={<UserRoundX className="h-6 w-6" aria-hidden="true" />}
        title="Not on the voter list"
        description="This wallet is not registered for this election. Ask the election administrator to add it, then reload this page."
        action={
          <Button variant="secondary" onClick={status.refetch}>
            Check again
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
}
