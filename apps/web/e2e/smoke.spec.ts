import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getJourneyState, greatCircleDistanceKm, parseRoute } from '@santa/core';
import { expect, test } from './fixtures.ts';
import { digits } from './route.ts';

// The committed route, parsed by the domain package independently of the app (SC-002).
const route = parseRoute(
  JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../packages/route-data/data/route.json'), 'utf8'),
  ),
);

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
  await page.goto('./');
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

  // Run a second of the page's (fake) clock: about 60 animation frames through the map updater,
  // deterministically, then require a clean console.
  await page.clock.runFor(1000);
  expect(consoleErrors).toEqual([]);
});

// Constitution III / SC-002: both views show Santa where the route says he is at a fixed time.
test('shows Santa at the expected position and gift count in 2D and in 3D', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');

  const injected = Date.parse('2026-12-24T22:27:30.000Z');
  const expectMatchesRoute = async () => {
    // The first state appears only after the first time sync (FR-006), and after a view switch
    // the marker must be drawn again; wait (bounded) for both, then read them together.
    await page
      .waitForFunction(
        () => window.__SANTA_STATE__ !== undefined && window.__SANTA_RENDERED__ !== undefined,
        null,
        { timeout: 5000 },
      )
      .catch(() => undefined); // the checks below then fail with a clear message
    // State and drawn marker read together, in one evaluation.
    const { shown, drawn, pageNow } = await page.evaluate(() => ({
      shown: window.__SANTA_STATE__,
      drawn: window.__SANTA_RENDERED__,
      pageNow: Date.now(),
    }));
    if (!shown) throw new Error('no journey state');
    if (!drawn) throw new Error('Santa was not drawn in this view');
    // The app runs on the injected time: not before it, and not ahead of the page's own clock.
    expect(shown.nowUtc).toBeGreaterThanOrEqual(injected);
    // (Slack for the time sync's round trip, which runs in real time.)
    expect(shown.nowUtc).toBeLessThanOrEqual(pageNow + 5000);
    const expected = getJourneyState(route, 2026, shown.nowUtc);
    expect(shown.phase).toBe(expected.phase);
    expect(greatCircleDistanceKm(shown.position, expected.position)).toBeLessThan(1);
    expect(shown.giftsDelivered).toBe(expected.giftsDelivered);
    expect(shown.nextStopIndex).toBe(expected.nextStopIndex);

    // What was last handed to the map in this view. Santa covers about 7 km/s here and the marker
    // is at most a frame older than the state, so 2 km is ample.
    expect(greatCircleDistanceKm({ lon: drawn[0], lat: drawn[1] }, expected.position)).toBeLessThan(
      2,
    );
    // What the panel shows (mid-leg, so the values are stable for minutes).
    const next = route.stops[expected.nextStopIndex ?? -1];
    if (!next) throw new Error('no next stop');
    await expect(page.getByTestId('info-next-stop')).toContainText(next.name);
    await expect
      .poll(async () => digits(await page.getByTestId('info-gifts').textContent()))
      .toBe(expected.giftsDelivered);
  };

  await expect(map).toHaveAttribute('data-view', '2d');
  await expectMatchesRoute();
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-view', '3d');
  // Forget what 2D drew, then run a few frames: the globe must draw Santa itself (this, not the
  // distance bound, is what proves the 3D view draws him).
  await page.evaluate(() => {
    delete window.__SANTA_RENDERED__;
  });
  await page.clock.runFor(100);
  await expectMatchesRoute();
});
