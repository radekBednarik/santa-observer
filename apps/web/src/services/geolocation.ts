// Interface stub for TDD (T061); implemented in T064.
import type { Route } from '@santa/core';

export type AreaResult =
  | { ok: true; stopIndex: number; distanceKm: number }
  | { ok: false; reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported' };

export function createGeolocation(_options: {
  route: Route;
  geolocation: Geolocation | undefined;
}) {
  return {
    requestArea: (): Promise<AreaResult> => Promise.reject(new Error('not implemented')),
  };
}
