// Santa's state as a pure function of (route, season year, instant). See data-model.md.
import type { GeoPoint, Route } from '../route/schema.ts';
import type { LegGeometry } from './leg.ts';
import { arrivalUtc, departureUtc, returnUtc } from '../route/times.ts';
import { legGeometries, pivotHeadingDeg, sampleLeg } from './leg.ts';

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
  giftsDelivered: number;
  departureUtc: number;
  returnUtc: number;
}

interface Timeline {
  departure: number;
  finish: number;
  arrivals: number[];
  /** giftsPrefix[k] = gifts of the first k stops. */
  giftsPrefix: number[];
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
    timeline = {
      departure: departureUtc(route, year),
      finish: returnUtc(route, year),
      arrivals: route.stops.map((_, i) => arrivalUtc(route, year, i)),
      giftsPrefix,
    };
    byYear.set(year, timeline);
  }
  return timeline;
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
  const { departure, finish, arrivals, giftsPrefix } = timelineFor(route, year);
  const legs = legGeometries(route);
  const lastIndex = route.stops.length - 1;
  const base = { departureUtc: departure, returnUtc: finish };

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
      giftsDelivered: giftsPrefix[route.stops.length] ?? 0,
    };
  }

  const visited = countArrivedBy(arrivals, nowUtc);
  const giftsDelivered = giftsPrefix[visited] ?? 0;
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
    giftsDelivered,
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
    };
  }

  const fraction = (nowUtc - legStartTime) / (nextArrivalUtc - legStartTime);
  const sample = sampleLeg(leg, fraction * leg.totalKm);
  return {
    ...base,
    ...progress,
    phase: 'in-flight',
    position: sample.position,
    headingDeg: sample.headingDeg,
    bankDeg: sample.bankDeg,
  };
}
