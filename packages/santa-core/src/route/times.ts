// Derived journey times per season year (data-model.md "Derived times"). All values are UTC ms.
import type { Route, Stop } from './schema.ts';

/** Local midnight of 25 Dec at UTC+0, moved earlier by the route's schedule shift (specs/012). */
const christmasMidnightUtc = (route: Route, year: number): number =>
  Date.UTC(year, 11, 25) - (route.scheduleShiftMinutes ?? 0) * 60_000;

function stopAt(route: Route, stopIndex: number): Stop {
  const stop = route.stops[stopIndex];
  if (!stop) {
    throw new RangeError(
      `stop index ${String(stopIndex)} out of range 0..${String(route.stops.length - 1)}`,
    );
  }
  return stop;
}

/** The season is the UTC calendar year of the instant (countdown from 1 Jan, summary until 31 Dec). */
export function seasonYear(nowUtc: number): number {
  return new Date(nowUtc).getUTCFullYear();
}

export function departureUtc(route: Route, year: number): number {
  return christmasMidnightUtc(route, year) - route.departureLocalMidnightOffsetMinutes * 60_000;
}

export function arrivalUtc(route: Route, year: number, stopIndex: number): number {
  const stop = stopAt(route, stopIndex);
  return (
    christmasMidnightUtc(route, year) -
    stop.utcOffsetMinutes * 60_000 +
    stop.arrivalOffsetSeconds * 1000
  );
}

export function departFromStopUtc(route: Route, year: number, stopIndex: number): number {
  return arrivalUtc(route, year, stopIndex) + route.dwellSeconds * 1000;
}

export function returnUtc(route: Route, year: number): number {
  return departFromStopUtc(route, year, route.stops.length - 1) + route.returnFlightSeconds * 1000;
}
