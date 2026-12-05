import { animationFrames, expect, test } from './fixtures.ts';

// Smoke: the composed stack serves the app, the map renderer starts (worker loads), and the
// journey engine runs on the mocked trusted clock.
test('loads the app, starts the map and computes Santa from the trusted time', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  // The real module worker (.mjs), not a helper chunk with a similar name.
  // Any console error (e.g. a failing frame listener) means a broken map even if it renders.
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  const worker = page.waitForResponse((r) => /maplibre-gl-worker-[^/]*\.mjs$/.test(r.url()));
  await setJourneyTime('2026-12-24T22:30:00.000Z');
  await page.goto('/');
  await expect(page.getByTestId('app-ready')).toBeVisible();

  expect((await worker).status()).toBe(200);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  // The map must fill the viewport, not collapse to zero height.
  const viewport = page.viewportSize();
  const box = await page.getByTestId('map').boundingBox();
  expect(box?.height).toBeGreaterThan((viewport?.height ?? 0) * 0.9);
  expect(box?.width).toBeGreaterThan((viewport?.width ?? 0) * 0.9);

  const state = await santaState();
  expect(state.trusted).toBe(true);
  expect(state.year).toBe(2026);
  expect(['in-flight', 'at-stop']).toContain(state.phase);
  expect(Math.abs(state.nowUtc - Date.parse('2026-12-24T22:30:00.000Z'))).toBeLessThan(60_000);

  // Let many frames run through the map updater, then require a clean console.
  await animationFrames(page, 60);
  expect(consoleErrors).toEqual([]);
});
