// Travelled path and remaining stops for drawing (data-model.md "Path geometry").
import type { GeoPoint, Route } from '../route/schema.ts';
import { densifyLeg, unwrapLongitudes, type LngLat } from '../geo/geo.ts';
import { getJourneyState, type JourneyState } from './state.ts';

/**
 * Densified completed legs, year-independent: legs[i] goes from home (i = 0) or stop i-1 to
 * stop i; legs[stops.length] is the flight home. Cached per immutable parsed route.
 */
const legCache = new WeakMap<Route, LngLat[][]>();

function legsFor(route: Route): LngLat[][] {
  let legs = legCache.get(route);
  if (!legs) {
    const points: GeoPoint[] = [route.home, ...route.stops, route.home];
    legs = points.slice(1).map((to, i) => densifyLeg(points[i] as GeoPoint, to));
    legCache.set(route, legs);
  }
  return legs;
}

/** Append `leg` without repeating its first point (shared with the previous leg's end). */
function appendLeg(path: LngLat[], leg: LngLat[]): void {
  for (let i = 1; i < leg.length; i++) path.push(leg[i] as LngLat);
}

const isPole = (p: GeoPoint) => Math.abs(p.lat) === 90;

/**
 * A pole has no meaningful longitude. Give a polar endpoint the longitude of its neighbour so
 * renderers do not draw a sideways spur along the top edge of a 2D map.
 */
function alignPolarEndpoints(path: LngLat[]): void {
  const first = path[0];
  const second = path[1];
  if (first && second && Math.abs(first[1]) === 90) path[0] = [second[0], first[1]];
  const last = path.at(-1);
  const beforeLast = path.at(-2);
  if (path.length > 1 && last && beforeLast && Math.abs(last[1]) === 90) {
    path[path.length - 1] = [beforeLast[0], last[1]];
  }
}

/**
 * Line from home through every visited stop to Santa's current position, densified along great
 * circles, with unwrapped longitudes so antimeridian crossings draw the short way.
 */
export function travelledPath(route: Route, year: number, nowUtc: number): LngLat[] {
  const state = getJourneyState(route, year, nowUtc);
  const path: LngLat[] = [[route.home.lon, route.home.lat]];
  if (state.phase === 'pre-departure') return path;

  const legs = legsFor(route);
  const completedLegs = state.phase === 'returned' ? legs.length : state.stopsVisited;
  for (let i = 0; i < completedLegs; i++) appendLeg(path, legs[i] as LngLat[]);

  if (state.phase === 'in-flight') {
    const lastStop = route.stops[state.lastStopIndex];
    const legStart: GeoPoint = lastStop ?? route.home;
    const moved = legStart.lat !== state.position.lat || legStart.lon !== state.position.lon;
    if (moved) appendLeg(path, densifyLeg(legStart, state.position));
  }
  if (isPole(route.home)) alignPolarEndpoints(path);
  return unwrapLongitudes(path);
}

/** Indices of stops not visited yet, in visit order. */
export function remainingStopIndices(state: JourneyState, route: Route): number[] {
  const remaining: number[] = [];
  for (let i = state.stopsVisited; i < route.stops.length; i++) remaining.push(i);
  return remaining;
}
