// Loads the validated route for the app; failures become results for the error screen.
import { RouteValidationError, type Route } from '@santa/core';
import { loadRoute } from '@santa/route-data';

export type RouteLoadResult =
  { ok: true; route: Route } | { ok: false; reason: 'invalid' | 'unavailable' };

export async function loadAppRoute(
  fetchImpl: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<RouteLoadResult> {
  try {
    return { ok: true, route: await loadRoute(fetchImpl) };
  } catch (error) {
    if (error instanceof RouteValidationError) {
      console.error('Route data is invalid:', error.message);
      return { ok: false, reason: 'invalid' };
    }
    console.error('Route data could not be loaded:', error);
    return { ok: false, reason: 'unavailable' };
  }
}
