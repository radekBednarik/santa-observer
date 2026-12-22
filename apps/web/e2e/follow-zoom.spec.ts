// specs/026 contracts/camera-input.md: zooming stays on the followed gift-bringer while Follow is on
// and goes to the pointer while it is off, in both views.
import type { Page } from '@playwright/test';
import { departFromStopUtc, getJourneyState } from '@santa/core';
import { expect, test } from './fixtures.ts';
import { flightNearLonelyLandmark, wheelTo } from './landmarks.ts';
import { journeyRoute } from './route.ts';

const Y = 2026;
const VIEWS = ['2d', '3d'] as const;

/** 20 s into a leg flown at middle latitudes, away from the 2D map's edges. */
function midLatitudeFlight(): string {
  for (let k = 61; k < journeyRoute.stops.length; k++) {
    const t = departFromStopUtc(journeyRoute, Y, k - 1) + 20_000;
    const state = getJourneyState(journeyRoute, Y, t);
    if (state.phase !== 'in-flight' || (state.nextArrivalUtc ?? 0) - t < 60_000) continue;
    if (Math.abs(state.position.lat) < 40) return new Date(t).toISOString();
  }
  throw new Error('no flight at middle latitudes');
}

async function open(page: Page, view: (typeof VIEWS)[number]) {
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  if (view === '3d') {
    await page.getByTestId('view-3d').click();
    await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
  }
}

const zoom = (page: Page) => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 0);

/**
 * Record, every frame, how far (px) the camera centre is from the gift-bringer. During a gesture the
 * camera was drawn a frame before the sample, and while the fingers rest it waits a second frame
 * (IDLE_FRAMES in follow.ts), so it may match their place now or up to two frames ago: on slow
 * software rendering the flight alone covers a few pixels in between.
 */
async function recordDrift(page: Page) {
  await page.evaluate(() => {
    const record = { max: 0, frames: 0 };
    (window as unknown as { drift: typeof record }).drift = record;
    const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    let recent: (readonly [number, number])[] = [];
    const sample = () => {
      const centre = window.__SANTA_MAP_CENTER__;
      const drawn = window.__SANTA_RENDERED__;
      if (centre && drawn) {
        const pxPerRadian = (512 * 2 ** (window.__SANTA_MAP_ZOOM__ ?? 0)) / (2 * Math.PI);
        const px = ([lon, lat]: readonly [number, number]) => {
          const dLon = ((((centre[0] - lon) % 360) + 540) % 360) - 180;
          return Math.hypot((dLon * Math.PI) / 180, y(centre[1]) - y(lat)) * pxPerRadian;
        };
        // Samples can outpace the drawing: count drawn places, not samples.
        const last = recent[0];
        if (last?.[0] !== drawn[0] || last[1] !== drawn[1]) {
          recent = [drawn, ...recent].slice(0, 3);
        }
        record.max = Math.max(record.max, Math.min(...recent.map(px)));
        record.frames += 1;
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

/** SC-001 and SC-003: at most 2 px in any recorded frame, and still following. */
async function expectNoDrift(page: Page) {
  const drift = await page.evaluate(
    () => (window as unknown as { drift: { max: number; frames: number } }).drift,
  );
  expect(drift.frames).toBeGreaterThan(5);
  expect(drift.max).toBeLessThanOrEqual(2);
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
}

for (const view of VIEWS) {
  test(`following: an off-centre wheel zoom stays on the gift-bringer (${view})`, async ({
    page,
    setJourneyTime,
  }) => {
    test.slow();
    await setJourneyTime(midLatitudeFlight());
    await open(page, view);
    const box = await page.getByTestId('map').boundingBox();
    if (!box) throw new Error('no map');
    await expect.poll(() => zoom(page)).toBeGreaterThan(0);
    // The follow start (tilt and close-up) is over once the centre is on the gift-bringer.
    await page.waitForTimeout(500);
    await recordDrift(page);

    // Clear of the panels, well away from the centre.
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.3);
    for (const [delta, sign] of [
      [-300, 1],
      [300, -1],
    ] as const) {
      const before = await zoom(page);
      for (let i = 0; i < 4; i++) {
        await page.mouse.wheel(0, delta);
        await page.waitForTimeout(80);
      }
      await expect.poll(async () => (await zoom(page)) * sign).toBeGreaterThan(before * sign + 0.5);
      await page.waitForTimeout(600);
    }

    const before = await zoom(page);
    await page.mouse.dblclick(box.x + box.width * 0.62, box.y + box.height * 0.3);
    await expect.poll(() => zoom(page)).toBeGreaterThan(before + 0.9);
    await page.waitForTimeout(300);

    await expectNoDrift(page);
  });

  test.describe('touch', () => {
    test.use({ hasTouch: true });

    test(`following: an off-centre pinch stays on the gift-bringer (${view})`, async ({
      page,
      setJourneyTime,
    }) => {
      test.slow();
      // Low quality from the start, so slow frames cannot change it before the pinch is under way.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setJourneyTime(midLatitudeFlight());
      await open(page, view);
      const box = await page.getByTestId('map').boundingBox();
      if (!box) throw new Error('no map');
      await expect.poll(() => zoom(page)).toBeGreaterThan(0);
      await expect(page.getByTestId('map')).toHaveAttribute('data-quality', 'low');
      await page.waitForTimeout(500);
      await recordDrift(page);

      // Two fingers spread while their midpoint wanders, too.
      const touch = await page.context().newCDPSession(page);
      const fingers = (step: number) => {
        const x = box.x + box.width * 0.62 + step * 8;
        const y = box.y + box.height * 0.35 + step * 6;
        const half = 40 + step * 20;
        return [
          { x: x - half, y, id: 0 },
          { x: x + half, y, id: 1 },
        ];
      };
      const before = await zoom(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(0) });
      for (let step = 1; step <= 5; step++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: fingers(step),
        });
        await page.waitForTimeout(50);
        // A change of drawing quality must not end the pinch (research R6).
        if (step === 2) await page.emulateMedia({ reducedMotion: 'no-preference' });
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      // The fingers spread 3.5 times: 1.8 levels, or 1.0 if the change of quality ended the pinch.
      await expect.poll(() => zoom(page)).toBeGreaterThan(before + 1.5);
      await page.waitForTimeout(600);

      await expectNoDrift(page);
    });
  });

  test(`not following: the wheel zooms at the pointer, also after following (${view})`, async ({
    page,
    setJourneyTime,
  }) => {
    test.slow();
    const target = flightNearLonelyLandmark();
    await setJourneyTime(new Date(target.t).toISOString());
    await open(page, view);
    await expect(page.locator('[data-places="ready"]')).toBeVisible();
    await wheelTo(page, 4.6, 'in');
    await page.getByTestId('follow-button').click();
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(600);

    // The landmark is off the centre: zoom with the pointer on it.
    const box = await page.getByTestId('map').boundingBox();
    if (!box) throw new Error('no map');
    const point = () =>
      page.evaluate((id) => window.__SANTA_GEO__?.landmarkPoint(id) ?? null, target.id);
    const from = await point();
    if (!from) throw new Error('no landmark point');
    expect(Math.hypot(from[0] - box.width / 2, from[1] - box.height / 2)).toBeGreaterThan(20);
    await wheelTo(page, (await zoom(page)) + 0.5, 'in', from);
    await page.waitForTimeout(600);
    const to = await point();
    if (!to) throw new Error('no landmark point');
    expect(Math.hypot(to[0] - from[0], to[1] - from[1])).toBeLessThanOrEqual(5);
  });
}
