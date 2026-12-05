import { expect, test } from './fixtures.ts';

// Sub-path deployment (specs/002-subpath-deployment): the app lives under its prefix, so it can
// share a host with other apps behind one reverse proxy.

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

  test('a neighbouring app on the same proxy still answers (US1 scenario 4)', async ({
    request,
  }) => {
    const neighbour = process.env.E2E_NEIGHBOUR_URL;
    test.skip(!neighbour, 'set E2E_NEIGHBOUR_URL to the URL of another app behind the proxy');
    const response = await request.get(neighbour ?? '');
    expect(response.status()).toBe(200);
  });

  // The container's own port, without the proxy (US3).
  const direct = process.env.E2E_DIRECT_URL ?? 'http://localhost:8080';

  test('the container root redirects to the app; other paths are not found', async ({
    request,
    baseURL,
  }) => {
    const prefix = new URL(baseURL ?? '').pathname; // e.g. /santa/

    const root = await request.get(new URL('/', direct).href, { maxRedirects: 0 });
    expect(root.status()).toBe(308);
    expect(root.headers().location).toBe(prefix);

    for (const path of ['/other', `${prefix.replace(/\/$/, '')}claus`, '/healthz']) {
      const response = await request.get(new URL(path, direct).href, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
      expect(response.headers()['content-type']).toContain('text/plain');
      expect(response.headers()['cache-control']).toBe('no-store');
      expect(response.headers()['x-content-type-options']).toBe('nosniff');
      expect(response.headers().server).toBeUndefined();
    }

    const health = await request.get(new URL(`${prefix}healthz`, direct).href);
    expect(health.status()).toBe(200);
    expect(await health.text()).toBe('ok');
  });
});
