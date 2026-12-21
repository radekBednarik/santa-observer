// Santa's state as a pure function of (route, season year, instant). See data-model.md.
import type { GeoPoint, Route } from '../route/schema.ts';
import type { LegGeometry } from './leg.ts';
import { arrivalUtc, departureUtc, returnUtc } from '../route/times.ts';
import { legGeometries, pivotHeadingDeg, sampleLeg } from './leg.ts';
import { insideSpan, spanOverlap } from './gifts.ts';
import { refreshmentState, type RefreshmentState } from '../refreshment/state.ts';
import { airDropOnLeg, legPathFraction, pitStopOnLeg, startInLegMs } from '../refreshment/times.ts';
import { encounterState, type EncounterState } from '../encounter/state.ts';
import { flightReadout, GROUNDED, type FlightReadout } from './flight.ts';

export type JourneyPhase = 'pre-departure' | 'in-flight' | 'at-stop' | 'returned';

export interface JourneyState {
  phase: JourneyPhase;
  /** At a pole, the longitude is the meridian of the adjacent leg (specs/006 research R6). */
  position: GeoPoint;
  /** Compass direction Santa faces: direction of travel in flight, held while parked. */
  headingDeg: number;
  /** Sideways lean of the sleigh in degrees, positive = right; non-zero only on a turn. */
  bankDeg: number;
  /** Index of the last visited stop, -1 before the first arrival. */
  lastStopIndex: number;
  /** Next stop, or null when heading home or returned. */
  nextStopIndex: number | null;
  /** Arrival at the next stop, at home on the last leg, or null once returned. */
  nextArrivalUtc: number | null;
  stopsVisited: number;
  /** Stop gifts of visited stops plus gifts dropped in flight over land (specs/007 R4). */
  giftsDelivered: number;
  /** In flight and over land: gifts are being dropped (specs/007). */
  overLand: boolean;
  departureUtc: number;
  returnUtc: number;
  /** Eggnog refreshments (specs/016): the one in progress, the next one, mugs drunk so far. */
  refreshment: RefreshmentState;
  /** Funny encounters (specs/024): the one in progress, the next one, how many so far. */
  encounter: EncounterState;
  /** Speed and altitude readouts (specs/017): GROUNDED unless flying. */
  flight: FlightReadout;
}

interface Timeline {
  departure: number;
  finish: number;
  arrivals: number[];
  /** giftsPrefix[k] = gifts of the first k stops. */
  giftsPrefix: number[];
  /** landSecondsPrefix[k] = seconds over land on legs 0..k-1 (stops.length + 2 entries). */
  landSecondsPrefix: number[];
  totalLandSeconds: number;
  /** World population minus the stop gifts: delivered in flight over land. */
  flightGifts: number;
}

// Derived per (route, year) once; parseRoute deep-freezes routes, so caching keeps
// getJourneyState pure from the caller's point of view while making it O(log n) per frame.
const timelines = new WeakMap<Route, Map<number, Timeline>>();

function timelineFor(route: Route, year: number): Timeline {
  let byYear = timelines.get(route);
  if (!byYear) {
    byYear = new Map();
    timelines.set(route, byYear);
  }
  let timeline = byYear.get(year);
  if (!timeline) {
    const giftsPrefix = [0];
    route.stops.forEach((stop, i) => giftsPrefix.push((giftsPrefix[i] ?? 0) + stop.gifts));
    const departure = departureUtc(route, year);
    const finish = returnUtc(route, year);
    const arrivals = route.stops.map((_, i) => arrivalUtc(route, year, i));
    const landSecondsPrefix = [0];
    route.landSpans.forEach((spans, k) => {
      const start = k === 0 ? departure : (arrivals[k - 1] as number) + route.dwellSeconds * 1000;
      const end = k < arrivals.length ? (arrivals[k] as number) : finish;
      // Parked at a pit stop drops no gifts: only the time actually flown counts (FR-009).
      const parkedMs = (pitStopOnLeg(route, k)?.durationSeconds ?? 0) * 1000;
      const seconds = (spanOverlap(spans, 1) * (end - start - parkedMs)) / 1000;
      landSecondsPrefix.push((landSecondsPrefix[k] ?? 0) + seconds);
    });
    timeline = {
      departure,
      finish,
      arrivals,
      giftsPrefix,
      landSecondsPrefix,
      totalLandSeconds: landSecondsPrefix.at(-1) ?? 0,
      flightGifts: route.worldPopulation.count - (giftsPrefix.at(-1) ?? 0),
    };
    byYear.set(year, timeline);
  }
  return timeline;
}

/**
 * Gifts dropped in flight after `landSeconds` over land: rounded down, so the count never
 * decreases, and exactly the whole in-flight share once all land has been flown over.
 */
function flightGiftsAfter(timeline: Timeline, landSeconds: number): number {
  const { flightGifts, totalLandSeconds } = timeline;
  if (flightGifts <= 0 || totalLandSeconds <= 0) return 0;
  if (landSeconds >= totalLandSeconds) return flightGifts;
  return Math.floor((flightGifts * landSeconds) / totalLandSeconds);
}

/** Number of arrivals at or before `now` (arrivals are strictly increasing). */
function countArrivedBy(arrivals: number[], now: number): number {
  let lo = 0;
  let hi = arrivals.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((arrivals[mid] as number) <= now) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function getJourneyState(route: Route, year: number, nowUtc: number): JourneyState {
  if (Number.isNaN(nowUtc)) throw new RangeError('getJourneyState: nowUtc is NaN');
  if (!Number.isInteger(year)) {
    throw new RangeError(`getJourneyState: year must be an integer, got ${String(year)}`);
  }
  const timeline = timelineFor(route, year);
  const { departure, finish, arrivals, giftsPrefix, landSecondsPrefix } = timeline;
  const legs = legGeometries(route);
  const lastIndex = route.stops.length - 1;
  const base = {
    departureUtc: departure,
    returnUtc: finish,
    refreshment: refreshmentState(route, year, nowUtc),
    encounter: encounterState(route, year, nowUtc),
  };

  if (nowUtc < departure) {
    const start = sampleLeg(legs[0] as LegGeometry, 0);
    return {
      ...base,
      phase: 'pre-departure',
      position: start.position,
      headingDeg: start.headingDeg,
      bankDeg: 0,
      lastStopIndex: -1,
      nextStopIndex: 0,
      nextArrivalUtc: arrivals[0] ?? null,
      stopsVisited: 0,
      giftsDelivered: 0,
      overLand: false,
      flight: GROUNDED,
    };
  }

  if (nowUtc >= finish) {
    const home = legs[legs.length - 1] as LegGeometry;
    const end = sampleLeg(home, home.totalKm);
    return {
      ...base,
      phase: 'returned',
      position: end.position,
      headingDeg: end.headingDeg,
      bankDeg: 0,
      lastStopIndex: lastIndex,
      nextStopIndex: null,
      nextArrivalUtc: null,
      stopsVisited: route.stops.length,
      giftsDelivered: route.worldPopulation.count,
      overLand: false,
      flight: GROUNDED,
    };
  }

  const visited = countArrivedBy(arrivals, nowUtc);
  const stopGifts = giftsPrefix[visited] ?? 0;
  const landBefore = landSecondsPrefix[visited] ?? 0;
  const lastStopIndex = visited - 1;
  const nextStopIndex = lastStopIndex < lastIndex ? lastStopIndex + 1 : null;
  const nextArrivalUtc = nextStopIndex === null ? finish : (arrivals[nextStopIndex] as number);
  // legs[visited] runs from the last visited stop (or home) to the next stop (or home).
  const leg = legs[visited] as LegGeometry;
  const legStartTime =
    lastStopIndex < 0 ? departure : (arrivals[lastStopIndex] as number) + route.dwellSeconds * 1000;
  const progress = {
    lastStopIndex,
    nextStopIndex,
    nextArrivalUtc,
    stopsVisited: visited,
  };

  if (nowUtc < legStartTime) {
    // Parked: face the way Santa arrived, or turn in place before a short hop (research R2a).
    const arrived = sampleLeg(legs[visited - 1] as LegGeometry, Number.POSITIVE_INFINITY);
    const { pivot } = leg;
    const remainingS = (legStartTime - nowUtc) / 1000;
    const headingDeg =
      pivot && remainingS < pivot.seconds
        ? pivotHeadingDeg(pivot, 1 - remainingS / pivot.seconds)
        : arrived.headingDeg;
    return {
      ...base,
      ...progress,
      phase: 'at-stop',
      position: sampleLeg(leg, 0).position,
      headingDeg,
      bankDeg: 0,
      giftsDelivered: stopGifts + flightGiftsAfter(timeline, landBefore),
      overLand: false,
      flight: GROUNDED,
    };
  }

  const legMs = nextArrivalUtc - legStartTime;
  const elapsedMs = nowUtc - legStartTime;
  const pit = pitStopOnLeg(route, visited);
  const spans = route.landSpans[visited] ?? [];
  const parkedMs = (pit?.durationSeconds ?? 0) * 1000;
  const fraction = legPathFraction(pit, elapsedMs, legMs);
  const landSeconds = landBefore + (spanOverlap(spans, fraction) * (legMs - parkedMs)) / 1000;
  const stopAt = pit ? startInLegMs(pit, legMs) : Number.POSITIVE_INFINITY;
  if (elapsedMs >= stopAt && elapsedMs < stopAt + parkedMs) {
    // Parked at the stand of a pit stop (specs/016 research R3): facing along the path, level.
    const parked = sampleLeg(leg, fraction * leg.totalKm);
    return {
      ...base,
      ...progress,
      phase: 'in-flight',
      position: parked.position,
      headingDeg: parked.headingDeg,
      bankDeg: 0,
      giftsDelivered: stopGifts + flightGiftsAfter(timeline, landSeconds),
      overLand: false,
      flight: GROUNDED,
    };
  }
  const sample = sampleLeg(leg, fraction * leg.totalKm);
  const drop = airDropOnLeg(route, visited);
  const flight = flightReadout({
    legKm: leg.totalKm,
    legMs,
    elapsedMs,
    ...(pit ? { pit: { startMs: stopAt, durationMs: parkedMs } } : {}),
    ...(drop
      ? { airDrop: { startMs: startInLegMs(drop, legMs), durationMs: drop.durationSeconds * 1000 } }
      : {}),
  });
  return {
    ...base,
    ...progress,
    phase: 'in-flight',
    position: sample.position,
    headingDeg: sample.headingDeg,
    bankDeg: sample.bankDeg,
    giftsDelivered: stopGifts + flightGiftsAfter(timeline, landSeconds),
    overLand: insideSpan(spans, fraction),
    flight,
  };
}
