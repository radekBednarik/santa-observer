// Keeps a TrustedClock synced with GET /api/time (FR-006, research.md R4).
import { createTrustedClock, type TrustedClock } from '@santa/core';

export interface TimeSyncOptions {
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  deviceNow?: () => number;
  monotonicNow?: () => number;
  /** Periodic resync interval. Default 10 min. */
  intervalMs?: number;
  /** Device time running ahead of monotonic time by more than this means the device slept. */
  wakeThresholdMs?: number;
  /** Event source for window events (pageshow, focus, online). Default `window`. */
  windowTarget?: EventTarget;
  /** Event source for visibilitychange. Default `document`. */
  documentTarget?: EventTarget & { visibilityState?: string };
}

export interface TimeSync {
  readonly clock: TrustedClock;
  /** Start syncing: an immediate sync, the interval and the wake events. */
  start(): void;
  stop(): void;
  /** Call once per frame; triggers a resync when the device appears to have slept. */
  tick(): void;
  /** Called after every completed sync (successful or not). Returns an unsubscribe function. */
  onSync(listener: () => void): () => void;
  /** Resolves once the first sync after start() has completed (successful or not). */
  readonly firstSync: Promise<void>;
}

const WAKE_EVENTS = ['pageshow', 'focus', 'online'] as const;

async function fetchServerTime(fetchImpl: NonNullable<TimeSyncOptions['fetchImpl']>) {
  const response = await fetchImpl(`${import.meta.env.BASE_URL}api/time`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`/api/time: HTTP ${String(response.status)}`);
  const body = (await response.json()) as { serverTimeMs?: unknown };
  if (typeof body.serverTimeMs !== 'number') throw new Error('/api/time: invalid body');
  return body.serverTimeMs;
}

export function createTimeSync(options: TimeSyncOptions = {}): TimeSync {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
  const deviceNow = options.deviceNow ?? (() => Date.now());
  const monotonicNow = options.monotonicNow ?? (() => performance.now());
  const intervalMs = options.intervalMs ?? 10 * 60_000;
  const wakeThresholdMs = options.wakeThresholdMs ?? 2_000;
  const windowTarget = options.windowTarget ?? window;
  const documentTarget = options.documentTarget ?? document;

  const clock = createTrustedClock({
    fetchServerTime: () => fetchServerTime(fetchImpl),
    deviceNow,
    monotonicNow,
  });

  let timer: ReturnType<typeof setInterval> | undefined;
  const syncListeners = new Set<() => void>();
  let resolveFirstSync: () => void = () => undefined;
  const firstSync = new Promise<void>((resolve) => {
    resolveFirstSync = resolve;
  });
  let lastDevice = deviceNow();
  let lastMono = monotonicNow();

  const sync = () => {
    void clock.sync().then(() => {
      // Operator diagnostic: a misconfigured /api/time leaves the clock silently untrusted.
      if (!clock.isTrusted) console.warn('Time sync failed: using the device clock (/api/time).');
      resolveFirstSync();
      for (const listener of syncListeners) listener();
    });
  };
  const onVisibility = () => {
    if (documentTarget.visibilityState !== 'hidden') sync();
  };

  return {
    clock,
    start() {
      if (timer !== undefined) return;
      sync();
      timer = setInterval(sync, intervalMs);
      documentTarget.addEventListener('visibilitychange', onVisibility);
      for (const type of WAKE_EVENTS) windowTarget.addEventListener(type, sync);
      lastDevice = deviceNow();
      lastMono = monotonicNow();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
      documentTarget.removeEventListener('visibilitychange', onVisibility);
      for (const type of WAKE_EVENTS) windowTarget.removeEventListener(type, sync);
    },
    firstSync,
    onSync(listener) {
      syncListeners.add(listener);
      return () => {
        syncListeners.delete(listener);
      };
    },
    tick() {
      if (timer === undefined) return;
      const device = deviceNow();
      const mono = monotonicNow();
      // The device clock is only a trigger here, never a time source.
      if (device - lastDevice - (mono - lastMono) > wakeThresholdMs) sync();
      lastDevice = device;
      lastMono = mono;
    },
  };
}
