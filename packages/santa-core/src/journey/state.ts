// Santa's state as a pure function of (route, season year, instant). See data-model.md.
import type { GeoPoint, Route } from '../route/schema.ts';
import { arrivalUtc, departureUtc, returnUtc } from '../route/times.ts';
import { initialBearingDeg, interpolateGreatCircle } from '../geo/geo.ts';

export type JourneyPhase = 'pre-departure' | 'in-flight' | 'at-stop' | 'returned';

export interface JourneyState {
  phase: JourneyPhase;
  position: GeoPoint;
  headingDeg: number;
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

const pointOf = (route: Route, index: number): GeoPoint => {
  const stop = route.stops[index];
  if (!stop) throw new RangeError(`stop index ${String(index)} out of range`);
  return { lat: stop.lat, lon: stop.lon };
};

export function getJourneyState(route: Route, year: number, nowUtc: number): JourneyState {
  if (Number.isNaN(nowUtc)) throw new RangeError('getJourneyState: nowUtc is NaN');
  if (!Number.isInteger(year)) {
    throw new RangeError(`getJourneyState: year must be an integer, got ${String(year)}`);
  }
  const { departure, finish, arrivals, giftsPrefix } = timelineFor(route, year);
  const lastIndex = route.stops.length - 1;
  const home: GeoPoint = { lat: route.home.lat, lon: route.home.lon };
  const base = { departureUtc: departure, returnUtc: finish };

  if (nowUtc < departure) {
    return {
      ...base,
      phase: 'pre-departure',
      position: home,
      headingDeg: initialBearingDeg(home, pointOf(route, 0)),
      lastStopIndex: -1,
      nextStopIndex: 0,
      nextArrivalUtc: arrivals[0] ?? null,
      stopsVisited: 0,
      giftsDelivered: 0,
    };
  }

  if (nowUtc >= finish) {
    return {
      ...base,
      phase: 'returned',
      position: home,
      headingDeg: 0,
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
  const legEnd = nextStopIndex === null ? home : pointOf(route, nextStopIndex);

  // Leg start: home before the first arrival, otherwise the last stop after its dwell.
  const legStartPoint = lastStopIndex < 0 ? home : pointOf(route, lastStopIndex);
  const legStartTime =
    lastStopIndex < 0 ? departure : (arrivals[lastStopIndex] as number) + route.dwellSeconds * 1000;

  if (nowUtc < legStartTime) {
    return {
      ...base,
      phase: 'at-stop',
      position: legStartPoint,
      headingDeg: initialBearingDeg(legStartPoint, legEnd),
      lastStopIndex,
      nextStopIndex,
      nextArrivalUtc,
      stopsVisited: visited,
      giftsDelivered,
    };
  }

  const fraction = (nowUtc - legStartTime) / (nextArrivalUtc - legStartTime);
  const position = interpolateGreatCircle(legStartPoint, legEnd, fraction);
  return {
    ...base,
    phase: 'in-flight',
    position,
    headingDeg: initialBearingDeg(position, legEnd),
    lastStopIndex,
    nextStopIndex,
    nextArrivalUtc,
    stopsVisited: visited,
    giftsDelivered,
  };
}
