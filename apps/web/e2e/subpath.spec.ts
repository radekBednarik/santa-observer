import { expect, test } from './fixtures.ts';

// Sub-path deployment (specs/002-subpath-deployment): the app lives under its prefix, so it can
// live on the same Pi as other apps, each with its own Nginx, port and prefix.

test('every request the page makes to its own host stays under the prefix (SC-001)', async ({
  page,
  baseURL,
  setJourneyTime,
}) => {
  const app = new URL(baseURL ?? '');
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === app.origin && !url.pathname.startsWith(app.pathname)) {
      outside.push(url.pathname);
    }
  });

  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  // Both views: each loads its own assets (sleigh icon, globe resources).
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-view', '3d');
  await page.getByTestId('view-2d').click();
  await expect(map).toHaveAttribute('data-view', '2d');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();

  expect(outside).toEqual([]);
});

test.describe('around the prefix', () => {
  // Plain HTTP requests: the same in every browser, so checked once.
  test.skip(({ browserName }) => browserName !== 'chromium', 'request-only spec');

  test('the port root redirects to the app; other paths are not found (US3)', async ({
    request,
    baseURL,
  }) => {
    const app = new URL(baseURL ?? '');
    const prefix = app.pathname; // e.g. /santa/

    const root = await request.get(new URL('/', app).href, { maxRedirects: 0 });
    expect(root.status()).toBe(308);
    // Host-relative, so it is right whatever host and port visitors used.
    expect(root.headers().location).toBe(prefix);
    expect(root.headers()['x-content-type-options']).toBe('nosniff');

    for (const path of ['/other', `${prefix.replace(/\/$/, '')}claus`, '/healthz', '/api/time']) {
      const response = await request.get(new URL(path, app).href, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
      expect(response.headers()['content-type']).toContain('text/plain');
      expect(response.headers()['cache-control']).toBe('no-store');
      expect(response.headers()['x-content-type-options']).toBe('nosniff');
    }

    const health = await request.get('healthz');
    expect(health.status()).toBe(200);
    expect(await health.text()).toBe('ok');
  });
});
