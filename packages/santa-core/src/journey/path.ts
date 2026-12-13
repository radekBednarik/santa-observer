// Travelled path and remaining stops for drawing (data-model.md "Path geometry").
import type { GeoPoint, Route } from '../route/schema.ts';
import { unwrapLongitudes, type LngLat } from '../geo/geo.ts';
import { densifyLegGeometry, legGeometries, type LegGeometry } from './leg.ts';
import { getJourneyState, type JourneyState } from './state.ts';
import { departFromStopUtc } from '../route/times.ts';
import { legPathFraction, pitStopOnLeg } from '../refreshment/times.ts';

/** Default spacing of path points along great circles. */
export const DEFAULT_PATH_STEP_KM = 100;

/**
 * Densified completed legs (departure arcs included, specs/006), year-independent: legs[i] goes
 * from home (i = 0) or stop i-1 to stop i; legs[stops.length] is the flight home. Cached per
 * immutable parsed route and step.
 */
const legCache = new WeakMap<Route, Map<number, LngLat[][]>>();

function legsFor(route: Route, stepKm: number): LngLat[][] {
  let byStep = legCache.get(route);
  if (!byStep) {
    byStep = new Map();
    legCache.set(route, byStep);
  }
  let legs = byStep.get(stepKm);
  if (!legs) {
    legs = legGeometries(route).map((leg) => densifyLegGeometry(leg, leg.totalKm, stepKm));
    byStep.set(stepKm, legs);
  }
  return legs;
}

/** Append `leg` without repeating its first point (shared with the previous leg's end). */
function appendLeg(path: LngLat[], leg: LngLat[]): void {
  for (let i = 1; i < leg.length; i++) path.push(leg[i] as LngLat);
}

const isPole = (p: GeoPoint) => Math.abs(p.lat) === 90;

/** Distance flown along the current leg, from the same time fraction getJourneyState uses. */
function flownDistanceKm(
  route: Route,
  year: number,
  leg: LegGeometry,
  state: JourneyState,
  nowUtc: number,
): number {
  const arrival = state.nextArrivalUtc as number;
  const legStart =
    state.lastStopIndex < 0
      ? state.departureUtc
      : departFromStopUtc(route, year, state.lastStopIndex);
  const pit = pitStopOnLeg(route, state.stopsVisited);
  return legPathFraction(pit, nowUtc - legStart, arrival - legStart) * leg.totalKm;
}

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

/** The flown path and where its completed legs end (the split point is the last of them). */
function buildTravelledPath(
  route: Route,
  year: number,
  nowUtc: number,
  stepKm: number,
): { path: LngLat[]; split: number; completedLegs: number } {
  const state = getJourneyState(route, year, nowUtc);
  const path: LngLat[] = [[route.home.lon, route.home.lat]];
  if (state.phase === 'pre-departure') return { path, split: 1, completedLegs: 0 };

  const legs = legsFor(route, stepKm);
  const completedLegs = state.phase === 'returned' ? legs.length : state.stopsVisited;
  for (let i = 0; i < completedLegs; i++) appendLeg(path, legs[i] as LngLat[]);
  const split = path.length;

  if (state.phase === 'in-flight') {
    const leg = legGeometries(route)[state.stopsVisited] as LegGeometry;
    const flownKm = flownDistanceKm(route, year, leg, state, nowUtc);
    if (flownKm > 0) appendLeg(path, densifyLegGeometry(leg, flownKm, stepKm));
  }
  if (isPole(route.home)) alignPolarEndpoints(path);
  return { path: unwrapLongitudes(path), split, completedLegs };
}

/**
 * Line from home through every visited stop to Santa's current position, densified along great
 * circles (points at most `stepKm` apart; larger steps are cheaper to draw), with unwrapped
 * longitudes so antimeridian crossings draw the short way.
 */
export function travelledPath(
  route: Route,
  year: number,
  nowUtc: number,
  options: { stepKm?: number } = {},
): LngLat[] {
  return buildTravelledPath(route, year, nowUtc, options.stepKm ?? DEFAULT_PATH_STEP_KM).path;
}

/** The travelled path in two parts that only change at different rates (specs/019 R5). */
export interface TravelledPathParts {
  /** Home through the end of the last completed leg (the whole path once returned). */
  flown: LngLat[];
  /** The last point of `flown`, then the current leg up to Santa (just that point when he is not flying). */
  head: LngLat[];
  /** Completed legs: `flown` changes only when this, the step, the route or the year changes. */
  completedLegs: number;
}

/**
 * `travelledPath` split where the completed legs end: `flown` followed by `head` without its first
 * point is exactly `travelledPath(...)` for the same inputs, with the same unwrapped longitudes.
 */
export function travelledPathParts(
  route: Route,
  year: number,
  nowUtc: number,
  options: { stepKm?: number } = {},
): TravelledPathParts {
  const { path, split, completedLegs } = buildTravelledPath(
    route,
    year,
    nowUtc,
    options.stepKm ?? DEFAULT_PATH_STEP_KM,
  );
  return { flown: path.slice(0, split), head: path.slice(split - 1), completedLegs };
}

/** Indices of stops not visited yet, in visit order. */
export function remainingStopIndices(state: JourneyState, route: Route): number[] {
  const remaining: number[] = [];
  for (let i = state.stopsVisited; i < route.stops.length; i++) remaining.push(i);
  return remaining;
}
