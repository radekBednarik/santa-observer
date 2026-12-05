// Device-independent clock synced against the server (FR-006, research.md R4).
import type { Clock } from './types.ts';

export interface TrustedClockOptions {
  /** Resolves to the server's UTC epoch ms (GET /api/time). */
  fetchServerTime: () => Promise<number>;
  /** Device wall clock; used only until the first successful sync. Default Date.now. */
  deviceNow?: () => number;
  /** Monotonic milliseconds, unaffected by wall-clock changes. Default performance.now. */
  monotonicNow?: () => number;
}

export interface TrustedClock extends Clock {
  /** Take samples and re-anchor; never rejects. Concurrent calls share one sync. */
  sync(): Promise<void>;
  /** True once at least one sync succeeded. */
  readonly isTrusted: boolean;
}

const SAMPLES = 3;

interface Anchor {
  /** Monotonic reading at the end of the best sample. */
  mono: number;
  /** Estimated true UTC at that moment: server + rtt/2. */
  utc: number;
}

function defaultMonotonicNow(): () => number {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf ? () => perf.now() : () => Date.now();
}

export function createTrustedClock(options: TrustedClockOptions): TrustedClock {
  const deviceNow = options.deviceNow ?? (() => Date.now());
  const monotonicNow = options.monotonicNow ?? defaultMonotonicNow();
  let anchor: Anchor | undefined;
  let inFlight: Promise<void> | undefined;

  async function sample(): Promise<{ rtt: number; anchor: Anchor } | undefined> {
    const start = monotonicNow();
    try {
      const server = await options.fetchServerTime();
      const end = monotonicNow();
      if (!Number.isFinite(server)) return undefined;
      const rtt = end - start;
      return { rtt, anchor: { mono: end, utc: server + rtt / 2 } };
    } catch {
      return undefined;
    }
  }

  async function runSync(): Promise<void> {
    let best: { rtt: number; anchor: Anchor } | undefined;
    for (let i = 0; i < SAMPLES; i++) {
      const result = await sample();
      if (result && (!best || result.rtt < best.rtt)) best = result;
    }
    // On total failure keep any earlier anchor: the monotonic clock keeps it valid.
    if (best) anchor = best.anchor;
  }

  return {
    now() {
      return anchor ? anchor.utc + (monotonicNow() - anchor.mono) : deviceNow();
    },
    sync() {
      inFlight ??= runSync().finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    },
    get isTrusted() {
      return anchor !== undefined;
    },
  };
}
