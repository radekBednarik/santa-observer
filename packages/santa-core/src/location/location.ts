// Interface stub for TDD (T060); implemented in T063.
import type { GeoPoint, Route } from '../route/schema.ts';

export type AreaStatus =
  | { status: 'upcoming'; arrivalUtc: number; distanceKm: number }
  | { status: 'visited'; arrivalUtc: number };

const notImplemented = (): never => {
  throw new Error('location: not implemented');
};

export const searchStops = (_route: Route, _query: string, _limit?: number): number[] =>
  notImplemented();
export const nearestStop = (_route: Route, _point: GeoPoint): number => notImplemented();
export const areaStatus = (
  _route: Route,
  _year: number,
  _nowUtc: number,
  _index: number,
): AreaStatus => notImplemented();
