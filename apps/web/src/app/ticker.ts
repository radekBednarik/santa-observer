// Frame loop (research.md R9): Santa's state is recomputed every animation frame from the active
// clock; React only receives a snapshot at most once per second.
import {
  getJourneyState,
  seasonYear,
  type Clock,
  type JourneyState,
  type Route,
} from '@santa/core';

export type FrameListener = (state: JourneyState, nowUtc: number) => void;

/** Read-only state exposed for e2e assertions (quickstart.md). */
export type SantaDebugState = Readonly<JourneyState & { nowUtc: number; year: number }>;

declare global {
  interface Window {
    __SANTA_STATE__?: SantaDebugState;
  }
}

export interface TickerOptions {
  route: Route;
  clock: Clock;
  /** Receives a snapshot at most once per `snapshotIntervalMs`. */
  onSnapshot: (state: JourneyState) => void;
  /** Called on every frame before listeners (e.g. TimeSync.tick for the wake detector). */
  onTick?: () => void;
  snapshotIntervalMs?: number;
  requestFrame?: (callback: () => void) => number;
  cancelFrame?: (handle: number) => void;
  monotonicNow?: () => number;
  documentTarget?: EventTarget & { visibilityState?: string };
  debugTarget?: { __SANTA_STATE__?: SantaDebugState };
}

export interface Ticker {
  start(): void;
  stop(): void;
  /** Swap the time source (live vs preview); takes effect immediately. */
  setClock(clock: Clock): void;
  subscribe(listener: FrameListener): () => void;
  /** Compute and publish right now (also used after visibility changes). */
  refresh(): void;
}

export function createTicker(options: TickerOptions): Ticker {
  const requestFrame = options.requestFrame ?? ((cb) => requestAnimationFrame(cb));
  const cancelFrame =
    options.cancelFrame ??
    ((h) => {
      cancelAnimationFrame(h);
    });
  const monotonicNow = options.monotonicNow ?? (() => performance.now());
  const documentTarget = options.documentTarget ?? document;
  const debugTarget = options.debugTarget ?? window;
  const snapshotIntervalMs = options.snapshotIntervalMs ?? 1000;

  const listeners = new Set<FrameListener>();
  let clock = options.clock;
  let handle: number | undefined;
  let running = false;
  let lastSnapshotAt = Number.NEGATIVE_INFINITY;

  function compute(forceSnapshot: boolean): void {
    options.onTick?.();
    const nowUtc = clock.now();
    const year = seasonYear(nowUtc);
    const state = getJourneyState(options.route, year, nowUtc);
    for (const listener of listeners) listener(state, nowUtc);
    debugTarget.__SANTA_STATE__ = Object.freeze({ ...state, nowUtc, year });
    const mono = monotonicNow();
    if (forceSnapshot || mono - lastSnapshotAt >= snapshotIntervalMs) {
      lastSnapshotAt = mono;
      options.onSnapshot(state);
    }
  }

  function loop(): void {
    if (!running) return;
    compute(false);
    handle = requestFrame(loop);
  }

  const onVisibility = () => {
    // Frames pause while hidden; on return jump straight to the current position.
    if (running && documentTarget.visibilityState !== 'hidden') compute(true);
  };

  return {
    start() {
      if (running) return;
      running = true;
      documentTarget.addEventListener('visibilitychange', onVisibility);
      compute(true);
      handle = requestFrame(loop);
    },
    stop() {
      running = false;
      if (handle !== undefined) cancelFrame(handle);
      handle = undefined;
      documentTarget.removeEventListener('visibilitychange', onVisibility);
    },
    setClock(next) {
      clock = next;
      if (running) compute(true);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      compute(true);
    },
  };
}
