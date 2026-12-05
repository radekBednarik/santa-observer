import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RouteValidationError } from '@santa/core';
import { loadRoute, routeUrl } from './index.ts';

const fakeFetch =
  (body: unknown, ok = true, status = 200) =>
  () =>
    Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

describe('@santa/route-data', () => {
  it('points routeUrl at the committed route.json', () => {
    expect(routeUrl).toMatch(/\/data\/route\.json$/);
  });

  it('loads and validates the route', async () => {
    const raw: unknown = JSON.parse(readFileSync(new URL(routeUrl), 'utf8'));
    const route = await loadRoute(fakeFetch(raw));
    expect(route.stops.length).toBeGreaterThanOrEqual(200);
  });

  it('rejects an HTTP error and invalid data', async () => {
    await expect(loadRoute(fakeFetch(null, false, 404))).rejects.toThrow(/404/);
    await expect(loadRoute(fakeFetch({ nope: true }))).rejects.toBeInstanceOf(RouteValidationError);
  });
});
