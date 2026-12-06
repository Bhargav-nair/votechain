import { Eye, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ballotModeLabel } from '@/lib/format';
import { BallotMode } from '@/types/votechain';

export function BallotModeBadge({ mode, className }: { mode: BallotMode; className?: string }) {
  const sealed = mode === BallotMode.Sealed;

  return (
    <Badge
      tone={sealed ? 'indigo' : 'slate'}
      icon={
        sealed ? (
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        )
      }
      className={className}
    >
      {ballotModeLabel(mode)}
    </Badge>
  );
}
