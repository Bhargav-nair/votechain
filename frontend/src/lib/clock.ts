type Listener = () => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setInterval> | null = null;

/** Current time in ms. 0 on the server, so server and hydration renders match. */
let snapshot = 0;

function tick(): void {
  snapshot = Date.now();
  for (const listener of listeners) listener();
}

export function subscribeToClock(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === null) {
    snapshot = Date.now();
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
