'use client';

import { Clock } from 'lucide-react';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface CountdownProps {
  target: bigint | number;
  label?: string;
  doneLabel?: string;
  className?: string;
  showIcon?: boolean;
}

export function Countdown({
  target,
  label,
  doneLabel = 'Now',
  className,
  showIcon = true,
}: CountdownProps) {
  const now = useNow();
  const remaining = Number(target) * 1000 - now;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-sm text-slate-600 tabular-nums',
        className,
      )}
    >
      {showIcon && <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {label && <span>{label}</span>}
      <span className="font-medium text-slate-900">
        {now === 0 ? '--' : remaining <= 0 ? doneLabel : formatDuration(remaining)}
      </span>
    </span>
  );
}
