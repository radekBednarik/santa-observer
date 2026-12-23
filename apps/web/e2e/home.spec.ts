import type { Page } from '@playwright/test';
import { bringerRoute, departureUtc, returnUtc } from '@santa/core';
import { expect, jumpClock, test } from './fixtures.ts';
import { journeyRoute } from './route.ts';

// specs/014-floating-home (contracts/home-ui.md, quickstart.md): the gift-bringer's floating home,
// the team parked in it, the roll-out before departure and the landing after the return.
const YEAR = 2026;
const DEP = departureUtc(journeyRoute, YEAR);
const RET = returnUtc(journeyRoute, YEAR);
const JEZISEK_DEP = departureUtc(bringerRoute(journeyRoute, 'jezisek'), YEAR);
const iso = (t: number) => new Date(t).toISOString();

type HomeInfo = NonNullable<Window['__SANTA_HOME__']>;
const homeInfo = (page: Page) => page.evaluate(() => window.__SANTA_HOME__ as HomeInfo);

async function open3d(page: Page, setJourneyTime: (iso: string) => Promise<void>, at: number) {
  await setJourneyTime(iso(at));
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-view', '3d');
  await expect(map).toHaveAttribute('data-santa-model', 'ready');
  await expect(map).toHaveAttribute('data-home', 'drawn');
  return map;
}

/** Freeze the page clock at `t` and let a few frames draw for that instant. */
async function freezeAt(page: Page, t: number) {
  await page.clock.pauseAt(t);
  await page.clock.runFor(100);
}

test.describe('floating home', () => {
  // Software WebGL in headless browsers: a smaller view keeps the globe responsive.
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test("parks Santa's team at the North Pole before departure (US1, SC-001)", async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open3d(page, setJourneyTime, DEP - 3_600_000);
    await expect(map).toHaveAttribute('data-home-phase', 'parked');
    const parts = await page.evaluate(() => window.__SANTA_HOME_PARTS__);
    expect(parts).toEqual(expect.arrayContaining(['island', 'garage', 'stables', 'tree', 'elves']));
    const home = await homeInfo(page);
    expect(home.bringer).toBe('santa');
    expect(home.shown).toBe(true);
    // In 3D the drawn home replaces the flat picture.
    await expect(map).toHaveAttribute('data-home-icon', 'hidden');
  });

  test('rolls out in the last 12 s and flies off at departure (US2, SC-002, SC-003)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open3d(page, setJourneyTime, DEP - 60_000);
    await freezeAt(page, DEP - 6_000);
    const leaving = await homeInfo(page);
    expect(leaving.kind).toBe('leaving');
    expect(leaving.progress).toBeGreaterThan(0.45);
    expect(leaving.progress).toBeLessThan(0.55);

    await jumpClock(page, 7_000);
    await expect(map).toHaveAttribute('data-home-phase', 'away');
    const away = await homeInfo(page);
    expect(away.shown).toBe(true);
    expect(away.carrier).toEqual({ x: 0, y: 0, z: 0, yawRad: 0 });
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
  });

  test('lands back home after the return (US3)', async ({ page, setJourneyTime }) => {
    const map = await open3d(page, setJourneyTime, RET - 60_000);
    await expect(map).toHaveAttribute('data-home-phase', 'away');
    await freezeAt(page, RET + 6_000);
    const landing = await homeInfo(page);
    expect(landing.kind).toBe('landing');
    expect(landing.progress).toBeGreaterThan(0.45);
    expect(landing.progress).toBeLessThan(0.55);
    await jumpClock(page, 7_000);
    await expect(map).toHaveAttribute('data-home-phase', 'parked');
  });

  test('lets the visitor zoom in close to the home, and stays there (follow on)', async ({
    page,
    setJourneyTime,
  }) => {
    await open3d(page, setJourneyTime, DEP - 3_600_000);
    await expect.poll(() => page.evaluate(() => window.__SANTA_HOME__?.view?.bearing)).toBe(180);
    const before = (await page.evaluate(() => window.__SANTA_MAP_ZOOM__)) ?? 0;
    await page.mouse.move(480, 300);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(1500);
    const after = (await page.evaluate(() => window.__SANTA_MAP_ZOOM__)) ?? 0;
    expect(after).toBeGreaterThan(before + 2);
    // Still following, still centred on the home, which is still drawn.
    await expect(page.getByTestId('map')).toHaveAttribute('data-home', 'drawn');
    const [centre, view] = await page.evaluate(() => [
      window.__SANTA_MAP_CENTER__,
      window.__SANTA_HOME__?.view?.center,
    ]);
    expect(centre?.[1]).toBeCloseTo(view?.[1] ?? 0, 3);
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('stays parked instead of rolling out (FR-011)', async ({ page, setJourneyTime }) => {
      await open3d(page, setJourneyTime, DEP - 60_000);
      await freezeAt(page, DEP - 6_000);
      expect((await homeInfo(page)).kind).toBe('parked');
    });
  });

  test("shows Ježíšek's stable in Bethlehem, and switches back (US4, FR-014)", async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open3d(page, setJourneyTime, JEZISEK_DEP - 3_600_000);
    await page.getByTestId('bringer-jezisek').click();
    await expect(map).toHaveAttribute('data-bringer', 'jezisek');
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_HOME_PARTS__))
      .toEqual(expect.arrayContaining(['cloud-island', 'stable', 'star']));
    await expect.poll(async () => (await homeInfo(page)).bringer).toBe('jezisek');
    await expect(map).toHaveAttribute('data-home-phase', 'parked');

    await page.getByTestId('bringer-santa').click();
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_HOME_PARTS__))
      .toEqual(expect.arrayContaining(['garage', 'stables']));
    await expect.poll(async () => (await homeInfo(page)).bringer).toBe('santa');
  });

  test('marks the home with a flat picture in 2D (FR-013, SC-006)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(iso(DEP - 3_600_000));
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-2d').click();
    await expect(map).toHaveAttribute('data-view', '2d');
    await expect(map).toHaveAttribute('data-home-icon', 'visible');
    await expect(map).toHaveAttribute('data-santa-icon', 'visible');
  });
});
