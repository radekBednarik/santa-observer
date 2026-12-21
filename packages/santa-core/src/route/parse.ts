import * as v from 'valibot';
import { MIN_FIRST_FLIGHT_SECONDS, RouteSchema, type Route, type Stop } from './schema.ts';
import type { LandSpan } from '../journey/gifts.ts';
import { durationOf } from '../refreshment/phases.ts';
import { ENCOUNTER_KINDS } from '../encounter/phases.ts';

export class RouteValidationError extends Error {
  readonly path: string;
  readonly reason: string;

  constructor(path: string, reason: string) {
    super(`${path || '(root)'}: ${reason}`);
    this.name = 'RouteValidationError';
    this.path = path;
    this.reason = reason;
  }
}

/** Seconds relative to 25 Dec 00:00 UTC; year-independent (data-model.md "Derived times"). */
function relativeArrivalSeconds(stop: Stop): number {
  return -stop.utcOffsetMinutes * 60 + stop.arrivalOffsetSeconds;
}

function checkCrossFieldRules(route: Route): void {
  const firstSeen = new Map<string, number>();
  route.stops.forEach((stop, i) => {
    const previous = firstSeen.get(stop.id);
    if (previous !== undefined) {
      throw new RouteValidationError(
        `stops.${String(i)}.id`,
        `duplicate stop id '${stop.id}' (first used at stops.${String(previous)})`,
      );
    }
    firstSeen.set(stop.id, i);
  });

  const departureRelative = -route.departureLocalMidnightOffsetMinutes * 60;
  const [first] = route.stops;
  if (first && relativeArrivalSeconds(first) < departureRelative + MIN_FIRST_FLIGHT_SECONDS) {
    throw new RouteValidationError(
      'stops.0',
      `first arrival must be at least ${String(MIN_FIRST_FLIGHT_SECONDS)} s after departure`,
    );
  }

  const minGap = route.dwellSeconds + 1;
  for (let i = 1; i < route.stops.length; i++) {
    const gap =
      relativeArrivalSeconds(route.stops[i] as Stop) -
      relativeArrivalSeconds(route.stops[i - 1] as Stop);
    if (gap <= 0) {
      throw new RouteValidationError(
        `stops.${String(i)}`,
        'arrivals must be strictly increasing in visit order',
      );
    }
    if (gap < minGap) {
      throw new RouteValidationError(
        `stops.${String(i)}`,
        `arrival is ${String(gap)} s after the previous one; at least dwellSeconds + 1 (${String(minGap)} s) required`,
      );
    }
  }
}

function checkGiftRules(route: Route): void {
  const legs = route.stops.length + 1;
  if (route.landSpans.length !== legs) {
    throw new RouteValidationError(
      'landSpans',
      `must have one list per leg (${String(legs)}), got ${String(route.landSpans.length)}`,
    );
  }
  route.landSpans.forEach((spans, leg) => {
    for (let i = 1; i < spans.length; i++) {
      if ((spans[i] as LandSpan)[0] < (spans[i - 1] as LandSpan)[1]) {
        throw new RouteValidationError(
          `landSpans.${String(leg)}.${String(i)}`,
          'spans must be sorted and must not overlap',
        );
      }
    }
  });
  const stopGifts = route.stops.reduce((sum, stop) => sum + stop.gifts, 0);
  const { count } = route.worldPopulation;
  if (stopGifts > count) {
    throw new RouteValidationError(
      'worldPopulation.count',
      `stop gifts (${String(stopGifts)}) exceed the world population (${String(count)})`,
    );
  }
  if (count > stopGifts && route.landSpans.every((spans) => spans.length === 0)) {
    throw new RouteValidationError('landSpans', 'in-flight gifts need at least one over-land span');
  }
}

/** Leg `leg` (1..stops-1) flight seconds: from leaving stop `leg-1` to arriving at stop `leg`. */
function legFlightSeconds(route: Route, leg: number): number {
  return (
    relativeArrivalSeconds(route.stops[leg] as Stop) -
    relativeArrivalSeconds(route.stops[leg - 1] as Stop) -
    route.dwellSeconds
  );
}

/** Whether `[from, to]` (fractions of a leg) touches any of its land spans. */
const touchesLand = (spans: readonly LandSpan[], from: number, to: number) =>
  spans.some(([start, end]) => start < to && end > from);

const insideLand = (spans: readonly LandSpan[], at: number) =>
  spans.some(([start, end]) => at >= start && at <= end);

/** specs/016 data-model.md: refreshments between delivery stops, in leg order, on land or water. */
function checkRefreshmentRules(route: Route): void {
  const list = route.refreshments ?? [];
  const ids = new Set<string>();
  const names = new Set<string>();
  let previousLeg = 0;
  list.forEach((r, i) => {
    const path = `refreshments.${String(i)}`;
    const fail = (reason: string, field?: string): never => {
      throw new RouteValidationError(field ? `${path}.${field}` : path, reason);
    };
    if (ids.has(r.id)) fail(`duplicate refreshment id '${r.id}'`, 'id');
    ids.add(r.id);
    if (r.leg > route.stops.length - 1) {
      fail(`leg must be between 1 and ${String(route.stops.length - 1)} (between delivery stops)`);
    }
    if (r.leg <= previousLeg) fail('refreshments must be in strictly increasing leg order');
    previousLeg = r.leg;
    if (r.durationSeconds !== durationOf(r.kind)) {
      fail(`a ${r.kind} lasts ${String(durationOf(r.kind))} s`, 'durationSeconds');
    }
    const flight = legFlightSeconds(route, r.leg);
    const spans = route.landSpans[r.leg] ?? [];
    if (r.kind === 'pit-stop') {
      if (flight - r.durationSeconds < flight / 2) {
        fail('the leg is too short for a pit stop (flight left must be at least half the leg)');
      }
      if (!insideLand(spans, r.at)) fail('a pit stop must be over land');
      if (!r.names || r.country === undefined || r.countryCode === undefined) {
        fail('a pit stop needs names, country and countryCode');
      }
      for (const name of [r.names?.santa, r.names?.jezisek]) {
        if (name === undefined) continue;
        if (names.has(name)) fail(`duplicate stand name '${name}'`);
        names.add(name);
      }
    } else {
      const end = r.at + r.durationSeconds / flight;
      if (end > 1) fail('the air drop must end before the next stop');
      if (touchesLand(spans, r.at, end))
        fail('an air drop must be over water for its whole length');
      if (r.names || r.country !== undefined || r.countryCode !== undefined) {
        fail('an air drop has no stand names or country');
      }
    }
  });
}

/** A refreshment's window on its leg, as fractions of the leg's flight time. */
function refreshmentWindow(route: Route, r: NonNullable<Route['refreshments']>[number]) {
  const flight = legFlightSeconds(route, r.leg);
  const start = r.kind === 'pit-stop' ? r.at * (flight - r.durationSeconds) : r.at * flight;
  return [start / flight, (start + r.durationSeconds) / flight] as const;
}

/**
 * specs/024 data-model.md: encounters between delivery stops, in time order, each inside one
 * flight, clear of every refreshment, and every kind at least once.
 */
function checkEncounterRules(route: Route): void {
  const list = route.encounters ?? [];
  if (list.length === 0) return;
  const ids = new Set<string>();
  let previous: { leg: number; end: number } | null = null;
  list.forEach((e, i) => {
    const path = `encounters.${String(i)}`;
    const fail = (reason: string, field?: string): never => {
      throw new RouteValidationError(field ? `${path}.${field}` : path, reason);
    };
    if (ids.has(e.id)) fail(`duplicate encounter id '${e.id}'`, 'id');
    ids.add(e.id);
    if (e.leg > route.stops.length - 1) {
      fail(`leg must be between 1 and ${String(route.stops.length - 1)} (between delivery stops)`);
    }
    const flight = legFlightSeconds(route, e.leg);
    const end = e.at + e.durationSeconds / flight;
    if (end > 1) fail('the encounter must end before the next stop');
    if (previous && (e.leg < previous.leg || (e.leg === previous.leg && e.at < previous.end))) {
      fail('encounters must be in time order and must not overlap');
    }
    previous = { leg: e.leg, end };
    for (const r of route.refreshments ?? []) {
      if (r.leg !== e.leg) continue;
      const [from, to] = refreshmentWindow(route, r);
      if (from < end && to > e.at) fail(`overlaps refreshment '${r.id}'`);
    }
  });
  for (const kind of ENCOUNTER_KINDS) {
    if (!list.some((e) => e.kind === kind)) {
      throw new RouteValidationError('encounters', `every kind must appear; '${kind}' is missing`);
    }
  }
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * Validate unknown input as a Route (schema + cross-field rules). Throws RouteValidationError.
 * The result is deeply frozen: downstream caches (journey timelines, densified legs) rely on
 * parsed routes never changing.
 */
export function parseRoute(input: unknown): Route {
  const result = v.safeParse(RouteSchema, input);
  if (!result.success) {
    const [issue] = result.issues;
    throw new RouteValidationError(v.getDotPath(issue) ?? '', issue.message);
  }
  checkCrossFieldRules(result.output);
  checkGiftRules(result.output);
  checkRefreshmentRules(result.output);
  checkEncounterRules(result.output);
  return deepFreeze(result.output);
}
