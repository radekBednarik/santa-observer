// Frame loop (research.md R9): Santa's state is recomputed every animation frame from the active
// clock; React only receives a snapshot once per clock second (at most twice per real second
// when a preview runs fast).
import type { HomeFrameInfo } from '../map/home/homeFrame.ts';
import { createFrameGate } from './frameGate.ts';
import {
  getJourneyState,
  seasonYear,
  type Clock,
  type JourneyState,
  type Route,
} from '@santa/core';

/** The journey's update cap on a healthy device (specs/019 FR-001). */
export const DEFAULT_MAX_FPS = 60;

export type FrameListener = (state: JourneyState, nowUtc: number) => void;

/** Read-only state exposed for e2e assertions (quickstart.md). */
export type SantaDebugState = Readonly<
  Omit<JourneyState, 'position'> & {
    position: Readonly<JourneyState['position']>;
    nowUtc: number;
    year: number;
    /** Whether the active clock is synced with the server (false = device time). */
    trusted: boolean;
  }
>;

declare global {
  interface Window {
    __SANTA_STATE__?: SantaDebugState;
    /** Santa's marker as last drawn on the map, [lon, lat] (for tests and debugging). */
    __SANTA_RENDERED__?: readonly [number, number];
    /** The 3D sleigh team as last drawn (specs/003 contracts/ui-and-assets.md). */
    __SANTA_MODEL__?: {
      lng: number;
      lat: number;
      headingDeg: number;
      /** Lean in degrees, positive = right (specs/006). */
      bankDeg: number;
      sizePx: number;
      /** How far a close-up enlarges the team, 0..1 (specs/025). */
      closeUp: number;
      pose: number;
    };
    /** Falling gifts in the 3D view as last drawn (specs/007); 0 active in 2D. */
    __SANTA_GIFTS__?: { active: number; released: number };
    /** Parts of the built 3D sleigh (specs/011 contracts/ui-and-prefs.md). */
    __SANTA_MODEL_PARTS__?: string[];
    /** 3D gifts on visited cities drawn last frame (specs/011); 0 in 2D. */
    __SANTA_GIFTS_3D__?: { shown: number };
    /** The 3D home drawn last frame (specs/014 contracts/home-ui.md). */
    __SANTA_HOME__?: HomeFrameInfo;
    /** The built home's part names (specs/014). */
    __SANTA_HOME_PARTS__?: string[];
    /** Sunlight on the 3D team and home, last frame (specs/015 contracts/daynight.md). */
    __SANTA_LIGHTING__?: import('../map/model/sleighLayer.ts').FrameLighting;
    /** Refreshments drawn last frame (specs/016 contracts/refreshments.md). */
    __SANTA_REFRESHMENT__?: {
      helper: 'plane' | 'angels' | null;
      helperShown: boolean;
      mugShown: boolean;
      lift: number;
      /** Standing at a pit stop: no gallop (user feedback on specs/016). */
      parked: boolean;
      stands: number;
    };
    /** The funny encounter drawn last frame (specs/024 contracts/encounters.md). */
    __SANTA_ENCOUNTER__?: import('../map/model/encounterScene.ts').EncounterFrame;
    /** What the last daylight tick applied (specs/015 contracts/daynight.md). */
    __SANTA_DAYNIGHT__?: {
      glow: unknown;
      light: [number, number, number] | null;
      giftDaylight: Record<number, number>;
    };
    /** The night sky around the globe (specs/023 contracts/sky-debug.md). */
    __SANTA_SKY__?: import('../map/sky/skyLayer.ts').SkyDebug;
    /** Map pitch in degrees after each follow update or view switch. */
    __SANTA_MAP_PITCH__?: number;
    /** Map bearing in degrees after each frame or view switch (specs/005). */
    __SANTA_MAP_BEARING__?: number;
    /** Map centre `[lon, lat]` after each frame (specs/005). */
    __SANTA_MAP_CENTER__?: [number, number];
    /** Map zoom after each follow update (specs/014 tests). */
    __SANTA_MAP_ZOOM__?: number;
    /** The gift-bringer shown (specs/012). */
    __SANTA_BRINGER__?: 'santa' | 'jezisek';
    /** Santa's direction of travel in degrees, each frame (specs/005). */
    __SANTA_HEADING__?: number;
    /** The place names on the map (specs/020 contracts/ui-and-data.md). */
    __SANTA_GEO__?: {
      /** The `geo-*` layer ids present. */
      layers: string[];
      /** Names of the `geo-*` symbols drawn now, with their layer. */
      rendered(): { layer: string; name: string }[];
      /** Screen point of a landmark (CSS px in the map), or null when it is unknown. */
      landmarkPoint(id: string): [number, number] | null;
      /** The style's drawing order now, bottom to top. */
      layerOrder(): string[];
      /** The ring round the open tile's landmark, as drawn (specs/022). */
      ring(): { id: string; pulsing: boolean } | null;
      /** The landmarks the visitor can see now, as the tour sees them (specs/022 contracts/ui.md). */
      landmarksInView(): { id: string; fit: string; distanceKm: number }[];
    };
  }
}

export interface TickerOptions {
  route: Route;
  clock: Clock;
  /**
   * Receives a snapshot (and its instant) whenever the clock enters a new `snapshotIntervalMs`
   * period (each second, so a countdown never skips one), but no more often than twice per
   * interval of real time (fast preview clocks). Forced refreshes (time sync, clock swap,
   * visibility) publish at once and are not limited.
   */
  onSnapshot: (state: JourneyState, nowUtc: number) => void;
  /** Called on every frame before listeners (e.g. TimeSync.tick for the wake detector). */
  onTick?: () => void;
  /** Reports whether the active clock is trusted (exposed in the debug state). */
  isTrusted?: () => boolean;
  snapshotIntervalMs?: number;
  /** Schedules the next frame; the callback may receive the frame's timestamp (as rAF does). */
  requestFrame?: (callback: (frameTimeMs?: number) => void) => number;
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
  /** Swap the route flown (Santa or Ježíšek, specs/012); takes effect immediately. */
  setRoute(route: Route): void;
  subscribe(listener: FrameListener): () => void;
  /**
   * Cap the per-frame updates (specs/019 FR-001, FR-002): 60 by default, 30 in low quality.
   * Forced computes (start, refresh, clock or route change, page shown again) are never capped.
   */
  setMaxFps(fps: number): void;
  /**
   * Compute and publish right now. A no-op until start(): nothing may be shown before the
   * owner starts the ticker (e.g. before the first time sync, FR-006).
   */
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
  const gate = createFrameGate({ intervalMs: 1000 / DEFAULT_MAX_FPS });

  const listeners = new Set<FrameListener>();
  let clock = options.clock;
  let route = options.route;
  let handle: number | undefined;
  let running = false;
  let lastSnapshotAt = Number.NEGATIVE_INFINITY;
  let lastSnapshotPeriod = Number.NaN;
  // Each distinct failure is logged once while it keeps happening; a clean frame resets this so
  // a failure that returns later is reported again.
  const reported = new Set<string>();
  let failures = 0;

  function report(error: unknown): void {
    failures++;
    const message = error instanceof Error ? error.message : String(error);
    if (reported.has(message)) return;
    reported.add(message);
    console.error('Frame update failed:', error);
  }

  function compute(forceSnapshot: boolean): void {
    options.onTick?.();
    const nowUtc = clock.now();
    const year = seasonYear(nowUtc);
    const state = getJourneyState(route, year, nowUtc);
    // One failing listener (e.g. a map update) must not starve the others or the loop.
    for (const listener of listeners) {
      try {
        listener(state, nowUtc);
      } catch (error) {
        report(error);
      }
    }
    debugTarget.__SANTA_STATE__ = Object.freeze({
      ...state,
      position: Object.freeze({ ...state.position }),
      nowUtc,
      year,
      trusted: options.isTrusted?.() ?? true,
    });
    const mono = monotonicNow();
    const period = Math.floor(nowUtc / snapshotIntervalMs);
    if (
      forceSnapshot ||
      (period !== lastSnapshotPeriod && mono - lastSnapshotAt >= snapshotIntervalMs / 2)
    ) {
      // Forced snapshots (sync, clock swap, visibility) do not count towards the rate limit, so
      // the next second still appears on time.
      if (!forceSnapshot) lastSnapshotAt = mono;
      lastSnapshotPeriod = period;
      options.onSnapshot(state, nowUtc);
    }
  }

  function safeCompute(forceSnapshot: boolean): void {
    const before = failures;
    try {
      compute(forceSnapshot);
    } catch (error) {
      report(error);
    }
    if (failures === before) reported.clear();
  }

  function loop(frameTimeMs?: number): void {
    if (!running) return;
    // Schedule first: an exception in this frame must not stop the animation for good.
    handle = requestFrame(loop);
    // A frame sooner than the cap allows does nothing at all (specs/019 research R4).
    if (!gate.shouldRun(frameTimeMs ?? monotonicNow())) return;
    safeCompute(false);
  }

  const onVisibility = () => {
    // Frames pause while hidden; on return jump straight to the current position, and let the
    // next frame update too, whatever the cap's cadence was before (FR-006).
    if (running && documentTarget.visibilityState !== 'hidden') {
      gate.reset();
      safeCompute(true);
    }
  };

  return {
    start() {
      if (running) return;
      running = true;
      documentTarget.addEventListener('visibilitychange', onVisibility);
      handle = requestFrame(loop);
      safeCompute(true);
    },
    stop() {
      running = false;
      if (handle !== undefined) cancelFrame(handle);
      handle = undefined;
      documentTarget.removeEventListener('visibilitychange', onVisibility);
    },
    setClock(next) {
      clock = next;
      if (running) safeCompute(true);
    },
    setRoute(next) {
      if (next === route) return;
      route = next;
      if (running) safeCompute(true);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      if (running) safeCompute(true);
    },
    setMaxFps(fps) {
      gate.setInterval(1000 / fps);
    },
  };
}
