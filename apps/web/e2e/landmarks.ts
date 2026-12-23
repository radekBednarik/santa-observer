// Open a landmark's fact card by tapping it on the globe (specs/020, reused by specs/021).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import {
  departFromStopUtc,
  getJourneyState,
  greatCircleDistanceKm,
  parsePlaces,
} from '@santa/core';
import { expect } from './fixtures.ts';
import { journeyRoute } from './route.ts';

const Y = 2026;

export const places = parsePlaces(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../packages/route-data/data/places.json'),
      'utf8',
    ),
  ),
);

export const geo = (page: Page) => page.evaluate(() => window.__SANTA_GEO__?.rendered() ?? []);
const zoom = (page: Page) => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 0);

/**
 * Wheel the map until its zoom is past `target` (in: above it, out: below it), with the pointer `at`
 * a place on the map (px), by default its centre.
 */
export async function wheelTo(
  page: Page,
  target: number,
  direction: 'in' | 'out',
  at?: readonly [number, number],
  /** Wheel travel per step: larger is quicker but may pass the target by more. */
  step = 300,
) {
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('no map');
  const [x, y] = at ?? [box.width / 2, box.height / 2];
  await page.mouse.move(box.x + x, box.y + y);
  for (let i = 0; i < 20; i++) {
    const z = await zoom(page);
    if (direction === 'in' ? z >= target : z <= target) return;
    await page.mouse.wheel(0, direction === 'in' ? -step : step);
    await page.waitForTimeout(250);
  }
  throw new Error(`zoom did not reach ${String(target)} (${String(await zoom(page))})`);
}

/**
 * 40 s into a leg that passes within 300 km of a landmark with no stop within 40 km of it (a
 * stop under the tap would rightly win, specs/020 FR-009), with the landmark. `accept` narrows
 * the landmarks considered.
 */
export function flightNearLonelyLandmark(accept: (id: string) => boolean = () => true): {
  t: number;
  id: string;
  name: string;
} {
  const lonely = places.landmarks.filter(
    (l) =>
      accept(l.id) &&
      journeyRoute.stops.every(
        (s) => greatCircleDistanceKm({ lon: l.at[0], lat: l.at[1] }, s) > 40,
      ),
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

/**
 * With the page at `target.t`, switch to the globe, zoom in until the landmark is drawn and tap
 * it until its card opens. Following stays on (a zoom on the globe keeps following).
 */
export async function openLandmarkCard(page: Page, target: { id: string; name: string }) {
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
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
  return card;
}
