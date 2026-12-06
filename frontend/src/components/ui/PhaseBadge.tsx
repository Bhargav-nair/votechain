import { Badge } from '@/components/ui/Badge';
import { phaseColor, phaseLabel } from '@/lib/format';
import type { Phase } from '@/types/votechain';

export function PhaseBadge({ phase, className }: { phase: Phase; className?: string }) {
  return (
    <Badge tone={phaseColor(phase)} dot className={className}>
      {phaseLabel(phase)}
    </Badge>
  );
}
