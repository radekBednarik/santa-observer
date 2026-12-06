import * as v from 'valibot';
import { MIN_FIRST_FLIGHT_SECONDS, RouteSchema, type Route, type Stop } from './schema.ts';
import type { LandSpan } from '../journey/gifts.ts';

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
  return deepFreeze(result.output);
}
