import { expect, test } from '@playwright/test';

// The served HTTP contract (contracts/http-api.md), checked against the running container.
const CSP_PREFIX =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; connect-src 'self' ";
const CSP_SUFFIX = "; font-src 'self'; frame-ancestors 'none'; base-uri 'self'";

function expectSecurityHeaders(headers: Record<string, string>) {
  const csp = headers['content-security-policy'] ?? '';
  expect(csp.startsWith(CSP_PREFIX), csp).toBe(true);
  expect(csp.endsWith(CSP_SUFFIX), csp).toBe(true);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe('geolocation=(self)');
  expect(headers.server).toBeUndefined();
}

test.describe('HTTP contract', () => {
  test('GET /api/time returns the server time, never cached', async ({ request }) => {
    const before = Date.now();
    const response = await request.get('/api/time');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(response.headers()['cache-control']).toBe('no-store');
    expectSecurityHeaders(response.headers());
    const body = (await response.json()) as { serverTimeMs: unknown };
    expect(Object.keys(body)).toEqual(['serverTimeMs']);
    expect(Number.isInteger(body.serverTimeMs)).toBe(true);
    expect(Math.abs((body.serverTimeMs as number) - before)).toBeLessThan(5000);
  });

  test('GET /config.json returns exactly the map settings, revalidated', async ({ request }) => {
    const response = await request.get('/config.json');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(response.headers()['cache-control']).toBe('no-cache');
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['attribution', 'glyphsUrl', 'tilesUrl']);
    for (const value of Object.values(body)) expect(typeof value).toBe('string');
  });

  test('GET /healthz answers ok as plain text', async ({ request }) => {
    const response = await request.get('/healthz');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    expect(await response.text()).toBe('ok');
  });

  test('unknown paths fall back to the app, with security headers', async ({ request }) => {
    const response = await request.get('/some/unknown/path');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/html');
    expect(response.headers()['cache-control']).toBe('no-cache');
    expectSecurityHeaders(response.headers());
    expect(await response.text()).toContain('<div id="root">');
  });

  test('hashed route data is immutable; a missing hashed file is a real, uncached 404', async ({
    request,
  }) => {
    const html = await (await request.get('/')).text();
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1] ?? '');
    let routePath: string | undefined;
    for (const src of scripts) {
      routePath ??= /\/data\/route\.[\w-]+\.json/.exec(await (await request.get(src)).text())?.[0];
    }
    expect(routePath).toBeDefined();
    const route = await request.get(routePath ?? '');
    expect(route.status()).toBe(200);
    expect(route.headers()['cache-control']).toBe('public, max-age=31536000, immutable');

    const missing = await request.get('/assets/missing-0000.js');
    expect(missing.status()).toBe(404);
    expect(missing.headers()['cache-control']).toBe('no-store');
    expectSecurityHeaders(missing.headers());
  });
});
