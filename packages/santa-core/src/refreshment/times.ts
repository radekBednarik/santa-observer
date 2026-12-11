// When and where the refreshments happen (specs/016 data-model.md "Derived refreshment times").
import type { Refreshment, RefreshmentKind, Route } from '../route/schema.ts';
import { arrivalUtc, departFromStopUtc } from '../route/times.ts';
import { legGeometries, sampleLeg } from '../journey/leg.ts';
import { drinkWindow } from './phases.ts';

export interface RefreshmentTime {
  index: number;
  kind: RefreshmentKind;
  startUtc: number;
  endUtc: number;
  drinkStartUtc: number;
  drinkEndUtc: number;
}

/**
 * Start of a refreshment inside its leg, in ms after the leg's take-off. A pit stop takes its
 * duration out of the flight, which runs at an even (faster) speed around it (research R3); an
 * air drop leaves the flight as it is.
 */
export function startInLegMs(refreshment: Refreshment, flightMs: number): number {
  const durationMs = refreshment.durationSeconds * 1000;
  return refreshment.kind === 'pit-stop'
    ? refreshment.at * (flightMs - durationMs)
    : refreshment.at * flightMs;
}

/**
 * Path fraction flown `elapsedMs` into a leg of `legMs`, with its pit stop if it has one (research
 * R3): an even speed over `legMs - duration`, standing still at the stand in between.
 */
export function legPathFraction(
  pit: Refreshment | undefined,
  elapsedMs: number,
  legMs: number,
): number {
  if (!pit) return elapsedMs / legMs;
  const parkedMs = pit.durationSeconds * 1000;
  const flownMs = legMs - parkedMs;
  const stopAt = startInLegMs(pit, legMs);
  if (elapsedMs < stopAt) return elapsedMs / flownMs;
  if (elapsedMs < stopAt + parkedMs) return pit.at;
  return (elapsedMs - parkedMs) / flownMs;
}

const byKindCache = {
  'pit-stop': new WeakMap<Route, ReadonlyMap<number, Refreshment>>(),
  'air-drop': new WeakMap<Route, ReadonlyMap<number, Refreshment>>(),
};

/** The refreshment of a kind on a leg, if any (memoised; routes are frozen). */
function onLeg(route: Route, leg: number, kind: RefreshmentKind): Refreshment | undefined {
  const cache = byKindCache[kind];
  let byLeg = cache.get(route);
  if (!byLeg) {
    const map = new Map<number, Refreshment>();
    for (const r of route.refreshments ?? []) if (r.kind === kind) map.set(r.leg, r);
    byLeg = map;
    cache.set(route, byLeg);
  }
  return byLeg.get(leg);
}

/** The pit stop on a leg, if any. */
export function pitStopOnLeg(route: Route, leg: number): Refreshment | undefined {
  return onLeg(route, leg, 'pit-stop');
}

/** The air drop on a leg, if any (specs/017: the readouts dip during it). */
export function airDropOnLeg(route: Route, leg: number): Refreshment | undefined {
  return onLeg(route, leg, 'air-drop');
}

const cache = new WeakMap<Route, Map<number, readonly RefreshmentTime[]>>();

/** Every refreshment's times for a season year, in order (memoised; routes are frozen). */
export function refreshmentTimes(route: Route, year: number): readonly RefreshmentTime[] {
  let byYear = cache.get(route);
  if (!byYear) {
    byYear = new Map();
    cache.set(route, byYear);
  }
  let times = byYear.get(year);
  if (!times) {
    times = Object.freeze(
      (route.refreshments ?? []).map((r, index) => {
        const legStart = departFromStopUtc(route, year, r.leg - 1);
        const flightMs = arrivalUtc(route, year, r.leg) - legStart;
        const startUtc = legStart + startInLegMs(r, flightMs);
        const drink = drinkWindow(r.kind);
        return Object.freeze({
          index,
          kind: r.kind,
          startUtc,
          endUtc: startUtc + r.durationSeconds * 1000,
          drinkStartUtc: startUtc + drink.start * 1000,
          drinkEndUtc: startUtc + drink.end * 1000,
        });
      }),
    );
    byYear.set(year, times);
  }
  return times;
}

export interface StandPoint {
  /** Index into `route.refreshments`. */
  index: number;
  lng: number;
  lat: number;
  /** Direction of travel at the stand (the parked heading). */
  headingDeg: number;
}

const standCache = new WeakMap<Route, readonly StandPoint[]>();

/** Where the pit-stop stands are: on the path of their leg at `at` (FR-006). */
export function standPoints(route: Route): readonly StandPoint[] {
  let points = standCache.get(route);
  if (!points) {
    const legs = legGeometries(route);
    const list: StandPoint[] = [];
    (route.refreshments ?? []).forEach((r, index) => {
      if (r.kind !== 'pit-stop') return;
      const leg = legs[r.leg];
      if (!leg) return;
      const sample = sampleLeg(leg, r.at * leg.totalKm);
      list.push(
        Object.freeze({
          index,
          lng: sample.position.lon,
          lat: sample.position.lat,
          headingDeg: sample.headingDeg,
        }),
      );
    });
    points = Object.freeze(list);
    standCache.set(route, points);
  }
  return points;
}
