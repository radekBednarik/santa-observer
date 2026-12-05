// Interface stub for TDD (T014); implemented in T015.
import type { Route } from './schema.ts';

const notImplemented = (): never => {
  throw new Error('times: not implemented');
};

export const seasonYear = (_nowUtc: number): number => notImplemented();
export const departureUtc = (_route: Route, _year: number): number => notImplemented();
export const arrivalUtc = (_route: Route, _year: number, _stopIndex: number): number =>
  notImplemented();
export const departFromStopUtc = (_route: Route, _year: number, _stopIndex: number): number =>
  notImplemented();
export const returnUtc = (_route: Route, _year: number): number => notImplemented();
