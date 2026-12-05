// Device-independent clock synced against the server (FR-006, research.md R4).
import type { Clock } from './types.ts';

export interface TrustedClockOptions {
  /** Resolves to the server's UTC epoch ms (GET /api/time). */
  fetchServerTime: () => Promise<number>;
  /** Device wall clock; used only until the first successful sync. Default Date.now. */
  deviceNow?: () => number;
  /** Monotonic milliseconds, unaffected by wall-clock changes. Default performance.now. */
  monotonicNow?: () => number;
  /** A sample that has not answered within this time counts as failed. Default 5000 ms. */
  sampleTimeoutMs?: number;
}

export interface TrustedClock extends Clock {
  /** Take samples and re-anchor; never rejects. Concurrent calls share one sync. */
  sync(): Promise<void>;
  /**
   * True once at least one sync succeeded. A later failed sync keeps the last anchor (the
   * monotonic clock keeps it valid), so the clock stays trusted. Callers should also resync
   * when the page wakes (pageshow, focus, online): monotonic time may not advance during
   * device sleep on some platforms.
   */
  readonly isTrusted: boolean;
}

const SAMPLES = 3;
const DEFAULT_SAMPLE_TIMEOUT_MS = 5_000;
// Server answers outside this window are misconfigurations (e.g. Unix seconds), not time.
const MIN_PLAUSIBLE_UTC = Date.UTC(2020, 0, 1);
const MAX_PLAUSIBLE_UTC = Date.UTC(2100, 0, 1);

/** Resolves to the promise's value, or rejects after `ms` (clearing the timer either way). */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no answer within ${String(ms)} ms`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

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
  const sampleTimeoutMs = options.sampleTimeoutMs ?? DEFAULT_SAMPLE_TIMEOUT_MS;
  let anchor: Anchor | undefined;
  let inFlight: Promise<void> | undefined;

  async function sample(): Promise<{ rtt: number; anchor: Anchor } | undefined> {
    const start = monotonicNow();
    try {
      const server = await withTimeout(options.fetchServerTime(), sampleTimeoutMs);
      const end = monotonicNow();
      if (!Number.isFinite(server) || server < MIN_PLAUSIBLE_UTC || server > MAX_PLAUSIBLE_UTC) {
        return undefined;
      }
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
