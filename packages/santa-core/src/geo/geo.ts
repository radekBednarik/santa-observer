// Interface stub for TDD (T016); implemented in T017.
import type { GeoPoint } from '../route/schema.ts';

export type LngLat = [lon: number, lat: number];

const notImplemented = (): never => {
  throw new Error('geo: not implemented');
};

export const greatCircleDistanceKm = (_a: GeoPoint, _b: GeoPoint): number => notImplemented();
export const interpolateGreatCircle = (_a: GeoPoint, _b: GeoPoint, _f: number): GeoPoint =>
  notImplemented();
export const initialBearingDeg = (_a: GeoPoint, _b: GeoPoint): number => notImplemented();
export const densifyLeg = (_a: GeoPoint, _b: GeoPoint, _stepKm?: number): LngLat[] =>
  notImplemented();
export const unwrapLongitudes = (_path: LngLat[]): LngLat[] => notImplemented();
