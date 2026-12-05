import { expect, test } from './fixtures.ts';

// FR-006: Santa is computed from server time only. With a slow /api/time, nothing is published
// until the first sync lands, even though the map style is ready earlier.
test('publishes no journey state before the first trusted time sync', async ({ page }) => {
  const start = Date.parse('2026-12-24T21:00:00.000Z');
  // /api/time is held until the "no state yet" checks are done, then answered (no sleeps).
  let release: () => void = () => undefined;
  let requested: () => void = () => undefined;
  const firstRequest = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/time', async (route) => {
    requested();
    await held;
    const serverTimeMs = await page.evaluate(() => Date.now());
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ serverTimeMs }),
    });
  });
  await page.clock.install({ time: start });
  await page.goto('./');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  // The app is waiting for server time (not just slow to ask): nothing is published yet.
  await firstRequest;
  expect(await page.evaluate(() => window.__SANTA_STATE__)).toBeUndefined();
  await expect(page.getByTestId('info-panel')).toHaveCount(0);
  release();

  await page.waitForFunction(() => window.__SANTA_STATE__ !== undefined, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__SANTA_STATE__?.trusted)).toBe(true);
  await expect(page.getByTestId('info-panel')).toBeVisible();
});
