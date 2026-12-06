'use client';

import { useEffect, useState } from 'react';

/**
 * Live countdown to a unix timestamp.
 * Ticks once per second and stops at zero. SSR-safe: the first render returns the value
 * computed from the client clock only after mount, so markup never mismatches.
 */
export function useCountdown(targetUnixSeconds: number | null | undefined): {
  secondsLeft: number;
  isElapsed: boolean;
  isReady: boolean;
} {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!targetUnixSeconds) return;

    const update = () => {
      const current = Math.floor(Date.now() / 1000);
      setNow(current);
      return current;
    };

    const current = update();
    if (current >= targetUnixSeconds) return;

    const timer = window.setInterval(() => {
      const next = update();
      if (next >= targetUnixSeconds) window.clearInterval(timer);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [targetUnixSeconds]);

  if (now === null || !targetUnixSeconds) {
    return { secondsLeft: 0, isElapsed: false, isReady: false };
  }

  const secondsLeft = Math.max(0, targetUnixSeconds - now);
  return { secondsLeft, isElapsed: secondsLeft === 0, isReady: true };
}
