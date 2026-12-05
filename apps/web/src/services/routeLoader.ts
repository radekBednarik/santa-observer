// Interface stub for TDD (T032); implemented in T033.
import type { Route } from '@santa/core';

export type RouteLoadResult =
  { ok: true; route: Route } | { ok: false; reason: 'invalid' | 'unavailable' };

export function loadAppRoute(
  _fetchImpl?: (url: string) => Promise<Response>,
): Promise<RouteLoadResult> {
  return Promise.reject(new Error('loadAppRoute: not implemented'));
}
