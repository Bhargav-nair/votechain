'use client';

import { useCallback, useEffect, useState } from 'react';
import { IS_DEPLOYED, POLL_INTERVAL_MS } from '@/lib/config';
import { decodeError } from '@/lib/web3/errors';
import { useRefresh } from '@/context/RefreshContext';
import type { ReadState } from '@/types/votechain';

interface Entry<T> {
  key: string;
  data: T | null;
  error: string | null;
  isLoading: boolean;
}

/**
 * Generic polling read against the read-only provider.
 *
 * `fetcher` must be memoised by the caller with useCallback. State is keyed by `cacheKey`,
 * so switching key shows a loading state during render instead of resetting state inside an
 * effect, and stale data for a previous key is never displayed.
 */
export function usePolledRead<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  enabled = true,
): ReadState<T> {
  const { version } = useRefresh();
  const active = enabled && IS_DEPLOYED;
  const [entry, setEntry] = useState<Entry<T>>(() => ({
    key: cacheKey,
    data: null,
    error: null,
    isLoading: active,
  }));
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!active) return;
    let live = true;

    const load = async () => {
      try {
        const result = await fetcher();
        if (!live) return;
        setEntry({ key: cacheKey, data: result, error: null, isLoading: false });
      } catch (err) {
        if (!live) return;
        const message = decodeError(err);
        setEntry((previous) => ({
          key: cacheKey,
          data: previous.key === cacheKey ? previous.data : null,
          error: message,
          isLoading: false,
        }));
      }
    };

    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_INTERVAL_MS);

    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [active, cacheKey, fetcher, tick, version]);

  const current: Entry<T> =
    entry.key === cacheKey ? entry : { key: cacheKey, data: null, error: null, isLoading: active };

  return { data: current.data, isLoading: current.isLoading, error: current.error, refetch };
}
