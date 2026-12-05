// "My location" helpers (data-model.md "My Location", FR-026 to FR-030). Pure functions; a
// visitor's point is used once and never stored here.
import type { GeoPoint, Route } from '../route/schema.ts';
import { arrivalUtc } from '../route/times.ts';
import { getJourneyState } from '../journey/state.ts';
import { greatCircleDistanceKm } from '../geo/geo.ts';

export type AreaStatus =
  | { status: 'upcoming'; arrivalUtc: number; distanceKm: number }
  | { status: 'visited'; arrivalUtc: number };

/** Lower-case, trimmed, without diacritics ("São Paulo" -> "sao paulo"). */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .trim();
}

const normalizedNames = new WeakMap<Route, { name: string; country: string }[]>();

function searchIndex(route: Route) {
  let index = normalizedNames.get(route);
  if (!index) {
    index = route.stops.map((stop) => ({
      name: normalize(stop.name),
      country: normalize(stop.country),
    }));
    normalizedNames.set(route, index);
  }
  return index;
}

/**
 * Stops whose city or country contains the query (case- and diacritic-insensitive). City-name
 * prefixes rank first, then country prefixes, then other matches; ties keep visit order.
 */
export function searchStops(route: Route, query: string, limit = 10): number[] {
  const q = normalize(query);
  if (q === '') return [];
  const ranked: { index: number; rank: number }[] = [];
  searchIndex(route).forEach(({ name, country }, index) => {
    let rank: number | undefined;
    if (name.startsWith(q)) rank = 0;
    else if (country.startsWith(q)) rank = 1;
    else if (name.includes(q)) rank = 2;
    else if (country.includes(q)) rank = 3;
    if (rank !== undefined) ranked.push({ index, rank });
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.index);
}

/** Index of the stop closest to `point` by great-circle distance. */
export function nearestStop(route: Route, point: GeoPoint): number {
  let best = 0;
  let bestKm = Number.POSITIVE_INFINITY;
  route.stops.forEach((stop, index) => {
    const km = greatCircleDistanceKm(point, stop);
    if (km < bestKm) {
      bestKm = km;
      best = index;
    }
  });
  return best;
}

/** ETA for a chosen stop: upcoming (with Santa's live distance) or visited (from arrival on). */
export function areaStatus(
  route: Route,
  year: number,
  nowUtc: number,
  stopIndex: number,
): AreaStatus {
  const arrival = arrivalUtc(route, year, stopIndex);
  if (nowUtc >= arrival) return { status: 'visited', arrivalUtc: arrival };
  const santa = getJourneyState(route, year, nowUtc).position;
  return {
    status: 'upcoming',
    arrivalUtc: arrival,
    distanceKm: greatCircleDistanceKm(santa, route.stops[stopIndex] as GeoPoint),
  };
}
