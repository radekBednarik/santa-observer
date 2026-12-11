import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUNTIME_DEFAULTS } from '@santa/core';
import { handle, type Env } from '../src/handler.ts';
import { securityHeaders } from '../src/headers.ts';
import { fakeAssets, SITE } from './fakeAssets.ts';

const ORIGIN = 'https://santa.example';

function env(vars: Record<string, string> = {}): Env {
  return { ASSETS: fakeAssets(SITE), ...vars };
}

function get(path: string, init?: RequestInit): Request {
  return new Request(`${ORIGIN}${path}`, init);
}

/** The four security headers, with the CSP for the given origins (contracts/http-api.md). */
function expectSecurityHeaders(response: Response, connectSrc = RUNTIME_DEFAULTS.MAP_CONNECT_SRC) {
  for (const [name, value] of Object.entries(securityHeaders(connectSrc))) {
    expect(response.headers.get(name), name).toBe(value);
  }
}

describe('GET /api/time', () => {
  it('returns the server time as JSON, never cached', async () => {
    const before = Date.now();
    const response = await handle(get('/api/time'), env());
    const after = Date.now();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expectSecurityHeaders(response);
    const body = (await response.json()) as { serverTimeMs: number };
    expect(Object.keys(body)).toEqual(['serverTimeMs']);
    expect(Number.isInteger(body.serverTimeMs)).toBe(true);
    expect(body.serverTimeMs).toBeGreaterThanOrEqual(before);
    expect(body.serverTimeMs).toBeLessThanOrEqual(after);
  });
});

describe('GET /config.json', () => {
  it('returns the 8 map settings in the Nginx order, revalidated', async () => {
    const response = await handle(get('/config.json'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    expectSecurityHeaders(response);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      tilesUrl: RUNTIME_DEFAULTS.TILES_URL,
      glyphsUrl: RUNTIME_DEFAULTS.GLYPHS_URL,
      attribution: RUNTIME_DEFAULTS.MAP_ATTRIBUTION,
      imageryUrl: RUNTIME_DEFAULTS.IMAGERY_URL,
      imageryAttribution: RUNTIME_DEFAULTS.IMAGERY_ATTRIBUTION,
      imageryMaxZoom: 14,
      nightLightsUrl: '',
      nightLightsAttribution: '',
    });
    expect(Object.keys(body)).toEqual([
      'tilesUrl',
      'glyphsUrl',
      'attribution',
      'imageryUrl',
      'imageryAttribution',
      'imageryMaxZoom',
      'nightLightsUrl',
      'nightLightsAttribution',
    ]);
  });
});

describe('GET /healthz', () => {
  it('answers ok as plain text', async () => {
    const response = await handle(get('/healthz'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expectSecurityHeaders(response);
    expect(await response.text()).toBe('ok');
  });
});

describe('methods on the endpoints', () => {
  it.each(['/api/time', '/config.json', '/healthz'])(
    'refuses POST to %s with 405 and no app data',
    async (path) => {
      const response = await handle(get(path, { method: 'POST', body: 'x' }), env());
      expect(response.status).toBe(405);
      expect(response.headers.get('Allow')).toBe('GET, HEAD');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
      expectSecurityHeaders(response);
      expect(await response.text()).toBe('405 Method Not Allowed');
    },
  );

  it.each(['/api/time', '/config.json', '/healthz'])(
    'answers HEAD %s like GET, without a body',
    async (path) => {
      const head = await handle(get(path, { method: 'HEAD' }), env());
      const full = await handle(get(path), env());
      expect(head.status).toBe(full.status);
      expect(head.headers.get('Content-Type')).toBe(full.headers.get('Content-Type'));
      expect(head.headers.get('Cache-Control')).toBe(full.headers.get('Cache-Control'));
      expectSecurityHeaders(head);
      expect(head.body).toBeNull();
    },
  );
});

describe('files and the single-page fallback', () => {
  it('serves the page at the root, revalidated', async () => {
    const response = await handle(get('/'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    expectSecurityHeaders(response);
    expect(await response.text()).toContain('<div id="root">');
  });

  it('serves an existing unhashed file, revalidated, keeping its validators', async () => {
    const response = await handle(get('/favicon.svg'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/svg+xml');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    expect(response.headers.get('ETag')).toBe('"abc"');
    expectSecurityHeaders(response);
  });

  it.each(['/some/deep/link', '/stop/42?t=1', '/missing.png'])(
    'answers the unknown path %s with the app page',
    async (path) => {
      const response = await handle(get(path), env());
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('text/html');
      expect(response.headers.get('Cache-Control')).toBe('no-cache');
      expectSecurityHeaders(response);
      expect(await response.text()).toContain('<div id="root">');
    },
  );

  it.each(['/assets/missing-abc.js', '/data/route.missing.json', '/assets/', '/data/'])(
    'answers the missing hashed file %s with a real, uncached 404',
    async (path) => {
      const response = await handle(get(path), env());
      expect(response.status).toBe(404);
      expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expectSecurityHeaders(response);
      expect(await response.text()).toBe('404 Not Found');
    },
  );

  it("gives the map's web worker the deployment's CSP: it governs the worker's tile fetches", async () => {
    const connectSrc = `${RUNTIME_DEFAULTS.MAP_CONNECT_SRC} https://tiles.example`;
    const assets = fakeAssets({
      '/assets/maplibre-gl-worker-abc.mjs': {
        body: 'self.onmessage = null',
        type: 'text/javascript',
      },
    });
    const response = await handle(get('/assets/maplibre-gl-worker-abc.mjs'), {
      ASSETS: assets,
      MAP_CONNECT_SRC: connectSrc,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expectSecurityHeaders(response, connectSrc);
  });

  it('keeps a hashed file immutable if one ever reaches the Worker', async () => {
    const response = await handle(get('/assets/index-abc.js'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expectSecurityHeaders(response);
  });

  it('answers HEAD for an unknown path like GET, without a body', async () => {
    const response = await handle(get('/some/deep/link', { method: 'HEAD' }), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html');
    expect(response.body).toBeNull();
  });
});

describe('settings from the Worker variables (US4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serves an override in config.json and in the CSP', async () => {
    const connectSrc = `${RUNTIME_DEFAULTS.MAP_CONNECT_SRC} https://tiles.example`;
    const vars = { IMAGERY_MAX_ZOOM: '12', MAP_CONNECT_SRC: connectSrc };
    const config = await handle(get('/config.json'), env(vars));
    expect(((await config.json()) as { imageryMaxZoom: unknown }).imageryMaxZoom).toBe(12);
    expectSecurityHeaders(config, connectSrc);
    expectSecurityHeaders(await handle(get('/'), env(vars)), connectSrc);
  });

  it.each([
    ['IMAGERY_MAX_ZOOM', '99'],
    ['MAP_ATTRIBUTION', 'OSM "contributors"'],
    ['MAP_CONNECT_SRC', 'https://a.example; script-src *'],
  ])('answers every request with a 500 naming %s when it is %j', async (name, value) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = env({ [name]: value });
    for (const path of ['/', '/some/deep/link', '/config.json', '/api/time', '/healthz']) {
      const response = await handle(get(path), broken);
      expect(response.status, path).toBe(500);
      expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      // The default, known-safe CSP: never one built from the invalid value.
      expectSecurityHeaders(response);
      expect(await response.text()).toContain(`santa-observer: ${name}`);
    }
    // Logged once for the deployment, not once per request.
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain(name);
  });

  it('warns once when the imagery origin is not allowed, and still serves', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const vars = env({ MAP_CONNECT_SRC: 'https://tiles.openfreemap.org' });
    expect((await handle(get('/config.json'), vars)).status).toBe(200);
    expect((await handle(get('/'), vars)).status).toBe(200);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('https://tiles.maps.eox.at');
  });
});
