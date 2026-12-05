// "Use my location" (FR-027, FR-028, FR-030): the browser is asked only on request; the
// coordinates go straight into nearestStop and the distance, and are then dropped.
import { greatCircleDistanceKm, nearestStop, type GeoPoint, type Route } from '@santa/core';

export type AreaResult =
  | { ok: true; stopIndex: number; distanceKm: number }
  | { ok: false; reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported' };

const OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 10_000,
  maximumAge: 3_600_000,
};

export function createGeolocation(options: { route: Route; geolocation: Geolocation | undefined }) {
  const { route, geolocation } = options;
  return {
    requestArea(): Promise<AreaResult> {
      if (!geolocation) return Promise.resolve({ ok: false, reason: 'unsupported' });
      return new Promise((resolve) => {
        geolocation.getCurrentPosition(
          ({ coords }) => {
            const point: GeoPoint = { lat: coords.latitude, lon: coords.longitude };
            const stopIndex = nearestStop(route, point);
            const stop = route.stops[stopIndex] as GeoPoint;
            resolve({ ok: true, stopIndex, distanceKm: greatCircleDistanceKm(point, stop) });
          },
          (error) => {
            const reason =
              error.code === error.PERMISSION_DENIED
                ? 'denied'
                : error.code === error.TIMEOUT
                  ? 'timeout'
                  : 'unavailable';
            resolve({ ok: false, reason });
          },
          OPTIONS,
        );
      });
    },
  };
}

/** The browser's geolocation, if any (absent in insecure contexts or old browsers). */
export const browserGeolocation = (): Geolocation | undefined =>
  typeof navigator !== 'undefined' && 'geolocation' in navigator
    ? navigator.geolocation
    : undefined;
