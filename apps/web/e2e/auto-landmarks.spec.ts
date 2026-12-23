// specs/022 quickstart: landmark tiles that open by themselves while following on the globe.
import type { Page } from '@playwright/test';
import {
  departFromStopUtc,
  departureUtc,
  getJourneyState,
  greatCircleDistanceKm,
} from '@santa/core';
import { expect, test } from './fixtures.ts';
import { flightNearLonelyLandmark, places, wheelTo } from './landmarks.ts';
import { journeyRoute } from './route.ts';

const Y = 2026;

/** 40 s into a leg of at least 3 minutes where `accept` likes the landmark distances (km, sorted). */
function flightWhere(accept: (km: number[]) => boolean): string {
  for (let k = 61; k < journeyRoute.stops.length; k++) {
    const t = departFromStopUtc(journeyRoute, Y, k - 1) + 40_000;
    const state = getJourneyState(journeyRoute, Y, t);
    if (state.phase !== 'in-flight' || (state.nextArrivalUtc ?? 0) - t < 140_000) continue;
    const km = places.landmarks
      .map((l) => greatCircleDistanceKm({ lon: l.at[0], lat: l.at[1] }, state.position))
      .sort((a, b) => a - b);
    if (accept(km)) return new Date(t).toISOString();
  }
  throw new Error('no such flight');
}
const overLandmarks = flightWhere((km) => (km[4] ?? Infinity) < 1200);
const overOcean = flightWhere((km) => (km[0] ?? 0) > 3500);

/** Landmarks with no stop close enough to catch a click meant for them. */
const lonely = new Set(
  places.landmarks
    .filter((l) =>
      journeyRoute.stops.every(
        (stop) => greatCircleDistanceKm({ lon: l.at[0], lat: l.at[1] }, stop) > 250,
      ),
    )
    .map((l) => l.id),
);

const card = (page: Page) => page.getByTestId('landmark-card');
const button = (page: Page) => page.getByTestId('auto-landmarks-button');
const inView = (page: Page) => page.evaluate(() => window.__SANTA_GEO__?.landmarksInView() ?? []);
const highlighted = (page: Page) => page.getByTestId('map').getAttribute('data-highlight');
const ring = (page: Page) => page.evaluate(() => window.__SANTA_GEO__?.ring() ?? null);
const names = new Map(places.landmarks.map((l) => [l.name, l.id]));
/** The landmark the open tile names. */
const shown = async (page: Page) => names.get((await card(page).locator('h2').textContent()) ?? '');

/** Open the globe over several landmarks, following, with the feature on. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const key = 'santa-observer:prefs:v1';
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      key,
      JSON.stringify({
        view: '3d',
        follow: true,
        basemap: 'night',
        snow: false,
        autoLandmarks: true,
      }),
    );
  });
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
  await expect(page.locator('[data-places="ready"]')).toBeVisible();
}

test('tiles open by themselves and go round the landmarks in view (US1, US2)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-origin', 'auto');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');

  // Early on: a slow machine falls to low quality later, where the ring rests.
  await expect.poll(async () => (await ring(page))?.pulsing).toBe(true);

  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const id = await shown(page);
    expect(id).toBeDefined();
    expect(seen.has(id ?? '')).toBe(false);
    seen.add(id ?? '');
    // It is in view, and it is the one highlighted, ring included.
    expect((await inView(page)).map((l) => l.id)).toContain(id);
    expect(await highlighted(page)).toBe(id);
    await expect.poll(async () => (await ring(page))?.id).toBe(id);
    const name = (await card(page).locator('h2').textContent()) ?? '';
    await page.clock.fastForward(10_500);
    await expect(card(page).locator('h2')).not.toHaveText(name);
  }
});

test('no tile opens over the open ocean (US1)', async ({ page, setJourneyTime }) => {
  await setJourneyTime(overOcean);
  await watch(page);
  expect(await inView(page)).toEqual([]);
  await page.clock.fastForward(5_000);
  await expect(card(page)).toHaveCount(0);
});

/** The panels and buttons the open tile lies over. */
function coveredByTile(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const tile = document.querySelector('.landmark-card')?.getBoundingClientRect();
    if (!tile) return ['no tile'];
    const overlays =
      '.info-panel, .preview-banner, .compass-button, .view-toggle, .follow-controls button, .my-location button';
    return [...document.querySelectorAll(overlays)]
      .filter((element) => {
        const r = element.getBoundingClientRect();
        return (
          r.left < tile.right && tile.left < r.right && r.top < tile.bottom && tile.top < r.bottom
        );
      })
      .map((element) => element.className);
  });
}

test('an automatic tile covers no panel and no button in any window (FR-017)', async ({
  page,
  setJourneyTime,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();
  // Time stands still, so the same tile stays open while the window changes.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await expect(card(page)).toBeVisible();
  for (const [width, height] of [
    [601, 720],
    [601, 501],
    [768, 1024],
    [899, 640],
    [900, 720],
    [1024, 501],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    const covered = await coveredByTile(page);
    // The switch that turns the tiles off can always be reached.
    await button(page).click({ trial: true });
    expect(covered, `${String(width)}x${String(height)}`).toEqual([]);
  }
});

test('tiles open in a 60x preview, clear of its controls in any window, and not at 600x (FR-016, FR-017)', async ({
  page,
  setJourneyTime,
}) => {
  test.slow();
  await setJourneyTime('2026-12-10T12:00:00Z');
  await watch(page);
  await expect(card(page)).toHaveCount(0);
  await page.getByTestId('preview-start').click();
  await page.clock.fastForward((Date.parse(overLandmarks) - departureUtc(journeyRoute, Y)) / 60);
  // Paused, he stays over the landmarks; tiles open all the same.
  await page.getByTestId('preview-pause').click();
  // The camera comes from the close look at his home.
  await wheelTo(page, 4.3, 'out');
  await expect(card(page)).toBeVisible();
  expect(await coveredByTile(page)).toEqual([]);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  for (const [width, height] of [
    [601, 720],
    [744, 700],
    [880, 720],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(await coveredByTile(page), `${String(width)}x${String(height)}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.resume();
  await page.getByTestId('preview-speed-600').click();
  await expect(card(page)).toHaveCount(0);
});

test('the visitor stays in control (US3)', async ({ page, setJourneyTime }) => {
  test.slow();
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();

  // Closing a tile skips its landmark; the others go on after a pause.
  const closed = await shown(page);
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.mouse.move(5, 5);
  await expect(card(page)).toBeVisible();
  expect(await shown(page)).not.toBe(closed);

  // Choosing its landmark on the map keeps it open (one without a city under the click, which wins).
  await expect(async () => {
    if (lonely.has((await shown(page)) ?? '')) return;
    await page.clock.fastForward(10_500);
    throw new Error('not yet');
  }).toPass({ intervals: [1000], timeout: 30_000 });
  const kept = await shown(page);
  const box = await page.getByTestId('map').boundingBox();
  if (!box || !kept) throw new Error('no tile');
  const at = await page.evaluate((id) => window.__SANTA_GEO__?.landmarkPoint(id), kept);
  if (!at) throw new Error('no point');
  await page.mouse.click(box.x + at[0], box.y + at[1]);
  await expect(card(page)).toHaveAttribute('data-origin', 'kept');
  await page.clock.fastForward(25_000);
  expect(await shown(page)).toBe(kept);
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  await expect(card(page)).toHaveAttribute('data-origin', 'auto');

  // Off: closed at once, and still off after a reload.
  await button(page).click();
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => ring(page)).toBeNull();
  await page.reload();
  await expect(page.locator('[data-places="ready"]')).toBeVisible();
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
  await page.clock.fastForward(5_000);
  await expect(card(page)).toHaveCount(0);
});

test('a tile stays while it is read or a dialog is open (FR-014)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();
  const name = (await card(page).locator('h2').textContent()) ?? '';
  await card(page).getByTestId('landmark-fact').hover();
  await page.clock.fastForward(20_000);
  await page.clock.fastForward(1_000);
  await expect(card(page).locator('h2')).toHaveText(name);
  await page.getByTestId('about-open').click();
  await page.clock.fastForward(20_000);
  await page.clock.fastForward(1_000);
  await expect(card(page).locator('h2')).toHaveText(name);
  await page.keyboard.press('Escape');
  await page.clock.fastForward(10_500);
  await expect(card(page).locator('h2')).not.toHaveText(name);
});

test('the highlight comes back after the browser resets the map graphics (US2)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();
  // As in context-restore.spec.ts: the standard extension takes the path of a real loss.
  const context = await page.evaluateHandle(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.maplibregl-canvas');
    const ext = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!ext) throw new Error('WEBGL_lose_context unavailable');
    ext.loseContext();
    return ext;
  });
  await expect(page.getByTestId('map')).not.toHaveAttribute('data-journey-ready', 'true');
  await context.evaluate((ext) => {
    ext.restoreContext();
  });
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await expect
    .poll(async () => {
      const id = (await ring(page))?.id;
      return id !== undefined && id === (await shown(page));
    })
    .toBe(true);
  // Both the place names and the journey came back: the highlight is still above the shading.
  const order = await page.evaluate(() => window.__SANTA_GEO__?.layerOrder() ?? []);
  const shading = Math.max(...order.map((id, i) => (id.startsWith('daynight') ? i : -1)));
  expect(shading).toBeGreaterThan(-1);
  expect(order.indexOf('geo-landmark-pulse')).toBeGreaterThan(shading);
});

test('a phone opens no tile and shows no button, the choice stays (US4)', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(overLandmarks);
  await watch(page);
  await expect(card(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card(page)).toHaveCount(0);
  await expect(button(page)).toHaveCount(0);
  await page.clock.fastForward(5_000);
  await expect(card(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page)).toBeVisible();
});

test('a landmark tapped on the 2D map is highlighted until its tile closes (US2)', async ({
  page,
  setJourneyTime,
}) => {
  test.slow();
  const target = flightNearLonelyLandmark();
  await setJourneyTime(new Date(target.t).toISOString());
  await page.goto('./');
  await expect(page.locator('[data-places="ready"]')).toBeVisible();
  await expect(button(page)).toHaveCount(0);
  await wheelTo(page, 5.6, 'in');
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('no map');
  await expect(async () => {
    const at = await page.evaluate((id) => window.__SANTA_GEO__?.landmarkPoint(id), target.id);
    if (!at) throw new Error('no point');
    await page.mouse.click(box.x + at[0], box.y + at[1]);
    await expect(card(page)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(card(page)).toHaveAttribute('data-origin', 'visitor');
  expect(await highlighted(page)).toBe(target.id);
  await expect.poll(async () => (await ring(page))?.id).toBe(target.id);
  await card(page).getByRole('button', { name: 'Close' }).click();
  await expect.poll(() => ring(page)).toBeNull();
  expect(await highlighted(page)).toBeNull();
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the ring is drawn but still (FR-006)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(overLandmarks);
    await watch(page);
    await expect(card(page)).toBeVisible();
    await expect.poll(() => ring(page)).toMatchObject({ pulsing: false });
    await page.waitForTimeout(500);
    expect(await ring(page)).toMatchObject({ pulsing: false });
  });
});
