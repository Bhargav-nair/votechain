'use client';

import { useMemo } from 'react';
import {
  Ban,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  ExternalLink,
  Eye,
  LockKeyhole,
  PlusCircle,
  UserCheck,
  UserMinus,
  UserRoundPlus,
  Vote,
} from 'lucide-react';
import { AddressChip } from '@/components/ui/AddressChip';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tooltip } from '@/components/ui/Tooltip';
import { useNow } from '@/hooks/useNow';
import { formatDateTime, shortHash, txUrl } from '@/lib/format';
import type { ActivityEvent, ActivityEventType } from '@/types/votechain';

export const ACTIVITY_PAGE_SIZE = 25;

const ICONS: Record<ActivityEventType, typeof Vote> = {
  ElectionCreated: PlusCircle,
  CandidateAdded: UserRoundPlus,
  VoterRegistered: UserCheck,
  VoterRemoved: UserMinus,
  ElectionUpdated: CalendarClock,
  ElectionCancelled: Ban,
  VoteCast: Vote,
  VoteCommitted: LockKeyhole,
  VoteRevealed: Eye,
};

const TONES: Record<ActivityEventType, string> = {
  ElectionCreated: 'bg-indigo-50 text-indigo-700',
  CandidateAdded: 'bg-slate-100 text-slate-600',
  VoterRegistered: 'bg-emerald-50 text-emerald-700',
  VoterRemoved: 'bg-rose-50 text-rose-700',
  ElectionUpdated: 'bg-amber-50 text-amber-700',
  ElectionCancelled: 'bg-rose-50 text-rose-700',
  VoteCast: 'bg-emerald-50 text-emerald-700',
  VoteCommitted: 'bg-indigo-50 text-indigo-700',
  VoteRevealed: 'bg-emerald-50 text-emerald-700',
};

export interface ActivityFeedProps {
  events: ActivityEvent[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  page: number;
  onPageChange: (page: number) => void;
  hasFilters: boolean;
}

export function ActivityFeed({
  events,
  isLoading,
  error,
  onRetry,
  page,
  onPageChange,
  hasFilters,
}: ActivityFeedProps) {
  const now = useNow();

  const pageCount = Math.max(1, Math.ceil(events.length / ACTIVITY_PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = useMemo(
    () =>
      events.slice(current * ACTIVITY_PAGE_SIZE, current * ACTIVITY_PAGE_SIZE + ACTIVITY_PAGE_SIZE),
    [events, current],
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        tone="error"
        icon={<CircleSlash className="h-6 w-6" aria-hidden="true" />}
        title="Could not read the event log"
        description={error}
        action={
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }

  if (events.length === 0) {
    return (
      <EmptyState
        icon={<CircleSlash className="h-6 w-6" aria-hidden="true" />}
        title={hasFilters ? 'No events match these filters' : 'No events yet'}
        description={
          hasFilters
            ? 'Widen the event types or clear the address search.'
            : 'Every registration, candidacy and ballot is recorded here as soon as it is mined.'
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {visible.map((event) => {
          const Icon = ICONS[event.type];
          const link = txUrl(event.txHash);

          return (
            <li key={event.key} className="flex items-start gap-3 px-4 py-3">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${TONES[event.type]}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-sm leading-6 text-slate-900">
                  {event.actor && (
                    <AddressChip address={event.actor} className="mr-1.5 align-middle" />
                  )}
                  {event.summary}
                </p>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <Tooltip content={formatDateTime(event.timestamp ?? 0)}>
                    <time
                      dateTime={
                        event.timestamp === null
                          ? undefined
                          : new Date(event.timestamp * 1000).toISOString()
                      }
                      className="cursor-default tabular-nums"
                    >
                      {relativeTime(event.timestamp, now)}
                    </time>
                  </Tooltip>

                  <span>Block {event.blockNumber}</span>

                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded font-mono text-indigo-600 underline underline-offset-2 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
                    >
                      {shortHash(event.txHash)}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="font-mono">{shortHash(event.txHash)}</span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <nav
        aria-label="Audit log pagination"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p className="text-sm text-slate-600" aria-live="polite">
          {events.length} event{events.length === 1 ? '' : 's'} · page {current + 1} of {pageCount}
        </p>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={current === 0}
            onClick={() => onPageChange(current - 1)}
            leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={current >= pageCount - 1}
            onClick={() => onPageChange(current + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </nav>
    </div>
  );
}

function relativeTime(timestamp: number | null, nowMs: number): string {
  if (timestamp === null) return 'time unknown';
  if (nowMs === 0) return formatDateTime(timestamp);

  const seconds = Math.max(0, Math.round(nowMs / 1000 - timestamp));
  if (seconds < 45) return 'just now';
  if (seconds < 90) return 'a minute ago';

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

  return formatDateTime(timestamp);
}
