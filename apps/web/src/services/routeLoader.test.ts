import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadAppRoute } from './routeLoader.ts';

type FetchLike = Parameters<typeof loadAppRoute>[0];
const respond =
  (body: unknown, status = 200): FetchLike =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('loadAppRoute', () => {
  it('returns the parsed route', async () => {
    // Vite rewrites `new URL(..., import.meta.url)` into asset URLs, so resolve from the
    // package directory (Vitest's working directory) instead.
    const file = join(process.cwd(), '../../packages/route-data/data/route.json');
    const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const result = await loadAppRoute(respond(raw));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.route.stops.length).toBeGreaterThanOrEqual(200);
  });

  it('returns an error result (not a throw) for an invalid route', async () => {
    const result = await loadAppRoute(respond({ schemaVersion: 99 }));
    expect(result).toEqual({ ok: false, reason: 'invalid' });
  });

  it('returns an error result for HTTP and network failures', async () => {
    await expect(loadAppRoute(respond({}, 404))).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    await expect(loadAppRoute(() => Promise.reject(new TypeError('offline')))).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });
});
