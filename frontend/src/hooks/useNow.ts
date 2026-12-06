'use client';

import { useSyncExternalStore } from 'react';
import { getClockServerSnapshot, getClockSnapshot, subscribeToClock } from '@/lib/clock';

/**
 * Current time in ms, ticking once a second. Returns 0 on the server and during hydration,
 * which callers treat as "clock not ready".
 */
export function useNow(): number {
  return useSyncExternalStore(subscribeToClock, getClockSnapshot, getClockServerSnapshot);
}
