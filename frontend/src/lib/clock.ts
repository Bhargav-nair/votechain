type Listener = () => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setInterval> | null = null;

/** Current time in ms (adjusted for large chain clock offsets). 0 on the server, so server and hydration renders match. */
let snapshot = 0;
let chainOffsetMs = 0;

function nowMs(): number {
  return Date.now() + chainOffsetMs;
}

/**
 * Synchronizes the UI clock when the blockchain timestamp differs from wall clock by more than
 * 30 seconds (e.g., skewed device clocks or local Hardhat nodes advanced with evm_increaseTime).
 */
export function syncChainClock(blockTimestampSeconds: number): void {
  if (!Number.isFinite(blockTimestampSeconds) || blockTimestampSeconds <= 0) return;
  const delta = blockTimestampSeconds * 1000 - Date.now();
  const nextOffset = Math.abs(delta) > 30_000 ? delta : 0;
  if (Math.abs(nextOffset - chainOffsetMs) > 5_000) {
    chainOffsetMs = nextOffset;
    if (timer !== null) {
      snapshot = nowMs();
      for (const listener of listeners) listener();
    }
  }
}

function tick(): void {
  snapshot = nowMs();
  for (const listener of listeners) listener();
}

export function subscribeToClock(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === null) {
    snapshot = nowMs();
    timer = setInterval(tick, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function getClockSnapshot(): number {
  return snapshot;
}

export function getClockServerSnapshot(): number {
  return 0;
}
