import { expect, test } from '@playwright/test';

// The served HTTP contract (contracts/http-api.md), checked against the running container.
// `connect-src` allows blob: for the 3D model's embedded textures (specs/003 research R9).
const CSP_PREFIX =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; connect-src 'self' blob: ";
const CSP_SUFFIX =
  "; font-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'";

/**
 * The app at the site root is the Cloudflare Workers target (specs/018-cloudflare-workers): the
 * Pi image refuses BASE_PATH=/. Run there with E2E_BASE_URL=http://localhost:8787/ (`pnpm cf:dev`).
 */
function atSiteRoot(baseURL: string | undefined): boolean {
  return new URL(baseURL ?? 'http://localhost/').pathname === '/';
}

function expectSecurityHeaders(headers: Record<string, string>) {
  const csp = headers['content-security-policy'] ?? '';
  expect(csp.startsWith(CSP_PREFIX), csp).toBe(true);
  expect(csp.endsWith(CSP_SUFFIX), csp).toBe(true);
  // Only origins in between (MAP_CONNECT_SRC), never another directive.
  expect(csp.slice(CSP_PREFIX.length, csp.length - CSP_SUFFIX.length)).not.toContain(';');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe('geolocation=(self)');
  // Nginx with server_tokens off: no version (specs/002 contract); Cloudflare names itself.
  expect([undefined, 'nginx', 'cloudflare']).toContain(headers.server);
}

test.describe('HTTP contract', () => {
  // Plain HTTP requests: the same in every browser, so checked once.
  test.skip(({ browserName }) => browserName !== 'chromium', 'request-only spec');

  test('GET api/time returns the server time, never cached', async ({ request }) => {
    const before = Date.now();
    const response = await request.get('api/time');
    const after = Date.now();
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(response.headers()['cache-control']).toBe('no-store');
    expectSecurityHeaders(response.headers());
    const body = (await response.json()) as { serverTimeMs: unknown };
    expect(Object.keys(body)).toEqual(['serverTimeMs']);
    expect(Number.isInteger(body.serverTimeMs)).toBe(true);
    // Within the request's own time window (with slack for clocks on different machines).
    expect(body.serverTimeMs as number).toBeGreaterThan(before - 5000);
    expect(body.serverTimeMs as number).toBeLessThan(after + 5000);
  });

  test('GET config.json returns exactly the map settings, revalidated', async ({ request }) => {
    const response = await request.get('config.json');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(response.headers()['cache-control']).toBe('no-cache');
    expectSecurityHeaders(response.headers());
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'attribution',
      'glyphsUrl',
      'imageryAttribution',
      'imageryMaxZoom',
      'imageryUrl',
      'nightLightsAttribution',
      'nightLightsUrl',
      'tilesUrl',
    ]);
    const { imageryMaxZoom, ...strings } = body;
    for (const value of Object.values(strings)) expect(typeof value).toBe('string');
    // A JSON number (specs/004 contracts/config-and-ui.md), 0-22.
    expect(Number.isInteger(imageryMaxZoom)).toBe(true);
    expect(imageryMaxZoom as number).toBeGreaterThanOrEqual(0);
    expect(imageryMaxZoom as number).toBeLessThanOrEqual(22);
  });

  test('the default CSP allows the satellite imagery origin and nothing else new (specs/004 FR-015)', async ({
    request,
  }) => {
    const csp = (await request.get('config.json')).headers()['content-security-policy'] ?? '';
    const origins = csp.slice(CSP_PREFIX.length, csp.length - CSP_SUFFIX.length).split(' ');
    expect(origins.sort()).toEqual(['https://tiles.maps.eox.at', 'https://tiles.openfreemap.org']);
  });

  test('the prefix without its slash redirects to the app, keeping the query', async ({
    request,
    baseURL,
  }) => {
    test.skip(atSiteRoot(baseURL), 'no prefix at the site root (Cloudflare)');
    // e.g. /santa from http://host/santa/
    const prefix = new URL(baseURL ?? '').pathname.replace(/\/$/, '');
    for (const [path, location] of [
      [prefix, `${prefix}/`],
      [`${prefix}?t=1`, `${prefix}/?t=1`],
    ] as const) {
      const response = await request.get(new URL(path, baseURL).href, { maxRedirects: 0 });
      expect(response.status(), path).toBe(308);
      // Host-relative, so it is right whatever host and port visitors used.
      expect(response.headers().location).toBe(location);
      expectSecurityHeaders(response.headers());
    }
  });

  test('GET healthz answers ok as plain text', async ({ request }) => {
    const response = await request.get('healthz');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    expectSecurityHeaders(response.headers());
    expect(await response.text()).toBe('ok');
  });

  test('unknown paths fall back to the app, with security headers', async ({ request }) => {
    const response = await request.get('some/unknown/path');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/html');
    expect(response.headers()['cache-control']).toBe('no-cache');
    expectSecurityHeaders(response.headers());
    expect(await response.text()).toContain('<div id="root">');
  });

  test('hashed route data is immutable; a missing hashed file is a real, uncached 404', async ({
    request,
    baseURL,
  }) => {
    const page = await request.get('./');
    expectSecurityHeaders(page.headers());
    const html = await page.text();
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1] ?? '');
    let routePath: string | undefined;
    for (const src of scripts) {
      // The full path, prefix included (e.g. /santa/data/route.<hash>.json).
      routePath ??= /(?:\/[\w-]+)*\/data\/route\.[\w-]+\.json/.exec(
        await (await request.get(src)).text(),
      )?.[0];
    }
    // The route is fetched by the entry bundle; if it ever moves to a lazy chunk, update this.
    expect(routePath).toBeDefined();
    const route = await request.get(routePath ?? '');
    expect(route.status()).toBe(200);
    expect(route.headers()['content-type']).toContain('application/json');
    expect(route.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expectSecurityHeaders(route.headers());

    // MapLibre's worker is an ES module: under nosniff it must be served as JavaScript.
    let workerPath: string | undefined;
    for (const src of scripts) {
      workerPath ??= /maplibre-gl-worker-[\w-]+\.mjs/.exec(
        await (await request.get(src)).text(),
      )?.[0];
    }
    expect(workerPath).toBeDefined();
    const worker = await request.get(`assets/${workerPath ?? ''}`);
    expect(worker.status()).toBe(200);
    expect(worker.headers()['content-type']).toContain('javascript');

    const script = await request.get(scripts[0] ?? '');
    expect(script.status()).toBe(200);
    expect(script.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(script.headers()['content-type']).toContain('javascript'); // matters under nosniff
    expectSecurityHeaders(script.headers());

    for (const path of ['assets/missing-0000.js', 'data/route.missing.json']) {
      const missing = await request.get(path);
      expect(missing.status(), path).toBe(404);
      expectSecurityHeaders(missing.headers());
      // On Cloudflare the asset layer answers these misses itself, without a body and with the
      // hashed files' header rule (specs/018 spec "Implementation finding").
      if (atSiteRoot(baseURL)) continue;
      expect(missing.headers()['cache-control']).toBe('no-store');
      expect(missing.headers()['content-type']).toContain('text/plain');
    }
  });
});
