import { Server } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { CHAIN_ID, CHAIN_NAME, RPC_URL } from '@/lib/config';

export function NotDeployedNotice() {
  return (
    <EmptyState
      icon={<Server className="h-6 w-6" aria-hidden="true" />}
      title={`VoteChain is not deployed on ${CHAIN_NAME} yet`}
      description={`No usable contract address and ABI were found for chain ${CHAIN_ID}. Deploy from the contracts project, then reload. The frontend is reading from ${RPC_URL}.`}
      action={
        <pre className="max-w-full overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 text-left font-mono text-xs leading-relaxed text-slate-100">
          {`cd contracts\nnpx hardhat node\nnpx hardhat run scripts/deploy.ts --network localhost`}
        </pre>
      }
    />
  );
}
