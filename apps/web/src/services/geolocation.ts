// "Use my location" (FR-027, FR-028, FR-030): the browser is asked only on request; the
// coordinates go straight into nearestStop and the distance, and are then dropped.
import { greatCircleDistanceKm, nearestStop, type GeoPoint, type Route } from '@santa/core';

export type AreaResult =
  | { ok: true; stopIndex: number; distanceKm: number }
  | { ok: false; reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported' };

/** The browser's timeout excludes time the permission prompt is open; give up on our side too. */
export const REQUEST_TIMEOUT_MS = 20_000;

const OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 10_000,
  maximumAge: 3_600_000,
};

export function createGeolocation(options: {
  route: Route;
  geolocation: Geolocation | undefined;
  requestTimeoutMs?: number;
}) {
  const { route, geolocation } = options;
  const requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
  return {
    requestArea(): Promise<AreaResult> {
      if (!geolocation) return Promise.resolve({ ok: false, reason: 'unsupported' });
      return new Promise((resolve) => {
        // Settle exactly once: a late browser callback after our own timeout is ignored.
        let settled = false;
        const settle = (result: AreaResult) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };
        const timer = setTimeout(() => {
          settle({ ok: false, reason: 'timeout' });
        }, requestTimeoutMs);
        try {
          geolocation.getCurrentPosition(
            ({ coords }) => {
              const point: GeoPoint = { lat: coords.latitude, lon: coords.longitude };
              const stopIndex = nearestStop(route, point);
              const stop = route.stops[stopIndex] as GeoPoint;
              settle({ ok: true, stopIndex, distanceKm: greatCircleDistanceKm(point, stop) });
            },
            (error) => {
              const reason =
                error.code === error.PERMISSION_DENIED
                  ? 'denied'
                  : error.code === error.TIMEOUT
                    ? 'timeout'
                    : 'unavailable';
              settle({ ok: false, reason });
            },
            OPTIONS,
          );
        } catch {
          // e.g. blocked by a permissions policy or an insecure context.
          settle({ ok: false, reason: 'unavailable' });
        }
      });
    },
  };
}

/** The browser's geolocation, if any (absent in insecure contexts or old browsers). */
export const browserGeolocation = (): Geolocation | undefined =>
  typeof navigator !== 'undefined' && 'geolocation' in navigator
    ? navigator.geolocation
    : undefined;
