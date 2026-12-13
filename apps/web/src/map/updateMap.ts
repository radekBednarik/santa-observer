// Drives the journey layers from the frame ticker (research.md R9): Santa every frame, the
// current leg of the travelled path on leg changes and at most 4x per second, the flown legs only
// when they change (specs/019 R5), visited flags only when they change.
import {
  seasonYear,
  sunPosition,
  travelledPathParts,
  type JourneyState,
  type Route,
} from '@santa/core';
import { createPopTracker } from './giftMarkers.ts';
import { giftPopsCollection, santaFeature, travelledFeature, type Projection } from './layers.ts';

/** The map operations the updater needs; MapView backs this with MapLibre sources. */
export interface MapSink {
  setSanta(feature: ReturnType<typeof santaFeature>): void;
  /** The flown legs: home through the last visited stop (specs/019 R5). */
  setTravelled(feature: ReturnType<typeof travelledFeature>): void;
  /** The current leg, from the last visited stop to Santa; starts where the flown legs end. */
  setTravelledHead(feature: ReturnType<typeof travelledFeature>): void;
  setVisited(stopIndex: number, visited: boolean): void;
  /** Mark (or unmark) the stop Santa is heading to next (FR-007). */
  setNext(stopIndex: number, next: boolean): void;
  /** A visited city's gift is (or no longer is) drawn by the pop layer (specs/011 FR-005). */
  setPopping(stopIndex: number, popping: boolean): void;
  setPops(collection: ReturnType<typeof giftPopsCollection>): void;
}

export interface GiftPop {
  stopIndex: number;
  scale: number;
}

export interface MapUpdater {
  /** Frame listener for the ticker. */
  update(state: JourneyState, nowUtc: number): void;
  /** Force the next frame to redraw everything (e.g. after a projection change). */
  invalidate(): void;
  /** Gifts popping as of the last update, for the 3D gifts. */
  pops(): readonly GiftPop[];
}

export interface MapUpdaterOptions {
  route: Route;
  sink: MapSink;
  projection: () => Projection;
  pathIntervalMs?: number;
  /** Spacing of path points (larger is cheaper to draw); read on every path redraw. */
  pathStepKm?: () => number;
  monotonicNow?: () => number;
  /** False under reduced motion or low quality: gifts appear without a pop. */
  animate?: () => boolean;
}

export function createMapUpdater(options: MapUpdaterOptions): MapUpdater {
  const { route, sink } = options;
  const pathIntervalMs = options.pathIntervalMs ?? 250;
  const monotonicNow = options.monotonicNow ?? (() => performance.now());

  let visitedCount = 0;
  let lastLeg: number | undefined;
  let lastPhase: JourneyState['phase'] | undefined;
  let lastPathAt = Number.NEGATIVE_INFINITY;
  // What the drawn flown legs were made from: redrawn only when this changes.
  let flownKey = '';
  let markedNext: number | null = null;
  let dirty = true;
  const tracker = createPopTracker();
  let currentPops: GiftPop[] = [];

  return {
    update(state, nowUtc) {
      const projection = options.projection();
      // The marker dims on the night side (specs/015 FR-014): the sun of the shown instant.
      const sun = sunPosition(nowUtc);
      sink.setSanta(santaFeature(state, projection, sun));

      const mono = monotonicNow();
      const legChanged = state.lastStopIndex !== lastLeg || state.phase !== lastPhase;
      if (dirty || legChanged || mono - lastPathAt >= pathIntervalMs) {
        const stepKm = options.pathStepKm?.();
        const year = seasonYear(nowUtc);
        const parts = travelledPathParts(
          route,
          year,
          nowUtc,
          stepKm === undefined ? {} : { stepKm },
        );
        const key = `${String(parts.completedLegs)}/${String(stepKm)}/${projection}/${String(year)}`;
        if (dirty || key !== flownKey) {
          sink.setTravelled(travelledFeature(parts.flown, projection));
          flownKey = key;
        }
        sink.setTravelledHead(travelledFeature(parts.head, projection));
        lastPathAt = mono;
        lastLeg = state.lastStopIndex;
        lastPhase = state.phase;
      }

      if (dirty) {
        for (let i = 0; i < route.stops.length; i++) sink.setVisited(i, i < state.stopsVisited);
      } else if (state.stopsVisited > visitedCount) {
        for (let i = visitedCount; i < state.stopsVisited; i++) sink.setVisited(i, true);
      } else if (state.stopsVisited < visitedCount) {
        // Time moved backwards (e.g. preview restart).
        for (let i = state.stopsVisited; i < visitedCount; i++) sink.setVisited(i, false);
      }
      visitedCount = state.stopsVisited;

      const started = tracker.update(state.stopsVisited, mono, options.animate?.() ?? true);
      for (const index of tracker.ended()) sink.setPopping(index, false);
      for (const index of started) sink.setPopping(index, true);
      const hadPops = currentPops.length > 0;
      currentPops = tracker
        .active()
        .map(({ stopIndex }) => ({ stopIndex, scale: tracker.scale(stopIndex, mono) }));
      if (currentPops.length > 0 || hadPops)
        sink.setPops(giftPopsCollection(route, currentPops, sun));

      const next = state.nextStopIndex;
      if (dirty || next !== markedNext) {
        if (markedNext !== null && markedNext !== next) sink.setNext(markedNext, false);
        if (next !== null) sink.setNext(next, true);
        markedNext = next;
      }
      dirty = false;
    },
    invalidate() {
      dirty = true;
    },
    pops: () => currentPops,
  };
}
