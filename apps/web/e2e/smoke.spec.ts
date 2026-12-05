import { expect, test } from './fixtures.ts';

// Smoke: the composed stack serves the app, the map renderer starts (worker loads), and the
// journey engine runs on the mocked trusted clock.
test('loads the app, starts the map and computes Santa from the trusted time', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  const worker = page.waitForResponse((r) => r.url().includes('maplibre-gl-worker'));
  await setJourneyTime('2026-12-24T22:30:00.000Z');
  await page.goto('/');
  await expect(page.getByTestId('app-ready')).toBeVisible();

  expect((await worker).status()).toBe(200);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const state = await santaState();
  expect(state.trusted).toBe(true);
  expect(state.year).toBe(2026);
  expect(['in-flight', 'at-stop']).toContain(state.phase);
  expect(Math.abs(state.nowUtc - Date.parse('2026-12-24T22:30:00.000Z'))).toBeLessThan(60_000);
});
