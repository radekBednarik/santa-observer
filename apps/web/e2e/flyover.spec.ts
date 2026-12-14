import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import {
  createFlyoverIndex,
  departFromStopUtc,
  flyoverText,
  greatCircleDistanceKm,
  getJourneyState,
  parsePlaces,
} from '@santa/core';
import { expect, readSantaState, test } from './fixtures.ts';
import { journeyRoute } from './route.ts';

// specs/020 quickstart A-D. The suite stubs the basemap's glyphs with empty ranges, so names that
// are text only are not drawn here; the landmark pictures are (their text is optional). The far
// tier's continent and ocean names are checked by the unit tests of the layer plan and visually.
const Y = 2026;
const places = parsePlaces(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../packages/route-data/data/places.json'),
      'utf8',
    ),
  ),
);
const index = createFlyoverIndex(places);
const continentOf = new Map(
  places.areas.filter((a) => a.kind === 'country').map((a) => [a.name, a.continent]),
);

/** Whether a readout names land in `continent` ("France · Europe" or "Alps · Austria"). */
const overLandIn = (text: string, continent: string) => {
  const [first = '', second = ''] = text.split(' · ');
  return (
    second === continent ||
    continentOf.get(second) === continent ||
    continentOf.get(first) === continent
  );
};

/** 40 s into the first leg after stop 60 that flies over land in `continent` (legs last minutes). */
function flightOver(continent: string): number {
  for (let k = 61; k < journeyRoute.stops.length; k++) {
    const t = departFromStopUtc(journeyRoute, Y, k - 1) + 40_000;
    const state = getJourneyState(journeyRoute, Y, t);
    if (state.phase !== 'in-flight' || state.flight.altitudeM <= 0) continue;
    if ((state.nextArrivalUtc ?? 0) - t < 40_000) continue;
    if (overLandIn(flyoverText(index, state.position), continent)) return t;
  }
  throw new Error(`no flight over ${continent}`);
}

/**
 * 40 s into a leg that passes within 300 km of a landmark with no stop within 40 km of it (a
 * stop under the tap would rightly win, FR-009), with the landmark.
 */
function flightNearLonelyLandmark(): { t: number; id: string; name: string } {
  const lonely = places.landmarks.filter((l) =>
    journeyRoute.stops.every((s) => greatCircleDistanceKm({ lon: l.at[0], lat: l.at[1] }, s) > 40),
  );
  for (let k = 61; k < journeyRoute.stops.length; k++) {
    const t = departFromStopUtc(journeyRoute, Y, k - 1) + 40_000;
    const state = getJourneyState(journeyRoute, Y, t);
    if (state.phase !== 'in-flight' || (state.nextArrivalUtc ?? 0) - t < 40_000) continue;
    const near = lonely.find(
      (l) => greatCircleDistanceKm({ lon: l.at[0], lat: l.at[1] }, state.position) < 300,
    );
    if (near) return { t, id: near.id, name: near.name };
  }
  throw new Error('no flight near a lonely landmark');
}

/** The readout as the panel computes it: on the position rounded to 0.01°. */
const expectedAt = (lon: number, lat: number) =>
  flyoverText(index, { lon: Math.round(lon * 100) / 100, lat: Math.round(lat * 100) / 100 });

const geo = (page: Page) => page.evaluate(() => window.__SANTA_GEO__?.rendered() ?? []);
const zoom = (page: Page) => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 0);

/** Wheel the map until its zoom is past `target` (in: above it, out: below it). */
async function wheelTo(page: Page, target: number, direction: 'in' | 'out') {
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('no map');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 20; i++) {
    const z = await zoom(page);
    if (direction === 'in' ? z >= target : z <= target) return;
    await page.mouse.wheel(0, direction === 'in' ? -300 : 300);
    await page.waitForTimeout(250);
  }
  throw new Error(`zoom did not reach ${String(target)} (${String(await zoom(page))})`);
}

test('the panel names what lies below in flight and hides it on the ground', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(new Date(flightOver('Europe')).toISOString());
  await page.goto('./');
  const row = page.getByTestId('info-flyover');
  await expect(row).toBeVisible();
  expect(overLandIn((await row.textContent()) ?? '', 'Europe')).toBe(true);
  // The panel's snapshot is at most a second old: it matches the state within a few tries.
  await expect
    .poll(async () => {
      const state = await readSantaState(page);
      const text = await row.textContent();
      return text === expectedAt(state.position.lon, state.position.lat);
    })
    .toBe(true);

  const state = await readSantaState(page);
  await page.clock.fastForward((state.nextArrivalUtc ?? state.nowUtc) - state.nowUtc + 1000);
  await expect(page.getByTestId('info-speed')).toHaveText('0 km/h');
  await expect(row).toHaveCount(0);
  // Its place stays, unseen, so the panel keeps its height.
  await expect(page.locator('.info-fact-placeholder')).toBeHidden();
});

for (const view of ['3d', '2d'] as const) {
  test(`landmarks appear from the middle height and not from far out (${view})`, async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(new Date(flightOver('Europe')).toISOString());
    await page.goto('./');
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    if (view === '3d') {
      await page.getByTestId('view-3d').click();
      await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
    }
    await expect(page.locator('[data-places="ready"]')).toBeVisible();
    const layers = await page.evaluate(() => window.__SANTA_GEO__?.layers ?? []);
    expect(layers).toEqual([
      'geo-landmark',
      'geo-river-label',
      'geo-region-label',
      'geo-continent-label',
      'geo-ocean-label',
    ]);

    await wheelTo(page, 5.6, 'in');
    await expect
      .poll(async () => (await geo(page)).filter((f) => f.layer === 'geo-landmark').length)
      .toBeGreaterThan(0);

    // Far out: on the globe following stops at zoom 4 (the tilted follow view, which already
    // names the middle tier), so let go of the gift-bringer first.
    if (view === '3d') await page.getByTestId('follow-button').click();
    await wheelTo(page, 3.2, 'out');
    await expect
      .poll(async () =>
        (await geo(page)).filter(
          (f) => f.layer === 'geo-landmark' || f.layer === 'geo-region-label',
        ),
      )
      .toEqual([]);
  });
}

test('tapping a landmark opens its fact card, following stays on, Escape closes it', async ({
  page,
  setJourneyTime,
}) => {
  const target = flightNearLonelyLandmark();
  await setJourneyTime(new Date(target.t).toISOString());
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  // On the globe a zoom keeps following (specs/005), so the tap can be checked against it.
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
  await expect(page.locator('[data-places="ready"]')).toBeVisible();
  await wheelTo(page, 5.6, 'in');
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await geo(page)).some((f) => f.name === target.name)).toBe(true);

  // The camera follows the gift-bringer, so the landmark drifts: read its point right before
  // the tap, and tap again if it moved away in between.
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('no map');
  const card = page.getByRole('dialog', { name: `Landmark: ${target.name}` });
  await expect(async () => {
    const point = await page.evaluate((id) => window.__SANTA_GEO__?.landmarkPoint(id), target.id);
    if (!point) throw new Error('no point');
    await page.mouse.click(box.x + point[0], box.y + point[1]);
    await expect(card).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  const landmark = places.landmarks.find((l) => l.id === target.id);
  await expect(page.getByTestId('landmark-country')).toHaveText(landmark?.country ?? '');
  await expect(page.getByTestId('landmark-fact')).toHaveText(landmark?.fact ?? '');
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('landmark-card')).toHaveCount(0);
});
