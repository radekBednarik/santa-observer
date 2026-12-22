import { bringerRoute, refreshmentTimes, standPoints } from '@santa/core';
import { expect, readSantaState, test } from './fixtures.ts';
import { journeyRoute } from './route.ts';

// specs/016-eggnog-refreshments (contracts/refreshments.md, quickstart.md): a fixed journey
// instant inside a pit stop and inside an air drop, read through the shared state, the panel and
// the views' frame info. No timing-based checks (Constitution III).

const Y = 2026;
const times = refreshmentTimes(journeyRoute, Y);
const pitIndex = journeyRoute.refreshments!.findIndex((r) => r.kind === 'pit-stop');
const dropIndex = journeyRoute.refreshments!.findIndex(
  (r, i) => r.kind === 'air-drop' && i > pitIndex,
);
const pit = journeyRoute.refreshments![pitIndex]!;
/** A minute into the pit stop: drinking (landing takes 20 s, drinking 140 s). */
const IN_PIT = new Date(times[pitIndex]!.startUtc + 60_000).toISOString();
/** Ten seconds into the drink of an air drop (fly-in 25 s, lower 15 s, drink 40 s). */
const IN_DROP = new Date(times[dropIndex]!.startUtc + 50_000).toISOString();
const jezisekDrop = refreshmentTimes(bringerRoute(journeyRoute, 'jezisek'), Y)[dropIndex]!;
const IN_JEZISEK_DROP = new Date(jezisekDrop.startUtc + 50_000).toISOString();
const AFTER = '2026-12-25T14:00:00.000Z';

test.describe('eggnog refreshments', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('a pit stop in 2D: parked, named in the panel, mug badge, stands on the map', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(IN_PIT);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    const state = await readSantaState(page);
    expect(state.refreshment.current).toMatchObject({ index: pitIndex, kind: 'pit-stop' });
    expect(state.refreshment.mugs).toBe(pitIndex);
    await expect(page.getByTestId('info-refreshment')).toHaveText(
      `Refreshing at ${pit.names!.santa}, ${pit.country!}`,
    );
    await expect(page.getByTestId('info-mugs')).toHaveText(String(pitIndex));
    await expect(page.getByTestId('info-next-refreshment')).toBeVisible();
    await expect(map).toHaveAttribute('data-stands', String(standPoints(journeyRoute).length));
    await expect(map).toHaveAttribute('data-refreshment-overlay', 'stand-eggnog');
    await expect(map).toHaveAttribute('data-stand-icons', 'visible');
    // Santa's trail is the light string alone, no glow line under it (user feedback).
    await expect(map).toHaveAttribute('data-trail-glow', 'off');
  });

  test('a pit stop on the globe: huts replace the mugs, the team stands still', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(IN_PIT);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await expect(map).toHaveAttribute('data-stand-icons', 'hidden');
    await page.waitForFunction(() => (window.__SANTA_REFRESHMENT__?.stands ?? 0) > 0);
    // Drinking at the stand: on the ground, the reindeer not galloping (user feedback).
    expect(await page.evaluate(() => window.__SANTA_REFRESHMENT__)).toMatchObject({
      lift: 0,
      parked: true,
      mugShown: true,
    });
  });

  test('an air drop on the globe: the biplane, the basket and a closer look', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(IN_DROP);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await expect(page.getByTestId('info-refreshment')).toHaveText('Eggnog air drop');
    await page.waitForFunction(() => window.__SANTA_REFRESHMENT__?.helperShown === true);
    const info = await page.evaluate(() => window.__SANTA_REFRESHMENT__);
    expect(info).toMatchObject({ helper: 'plane', helperShown: true, mugShown: true, lift: 1 });
    // The close-up (specs/025 FR-001, FR-003): one level over the follow zoom, the team at half
    // of the 600 px screen height.
    await page.waitForFunction(
      () => (window.__SANTA_MAP_ZOOM__ ?? 0) >= 4.9 && window.__SANTA_MODEL__?.closeUp === 1,
    );
    // SC-007: the helper hangs about 0.9 team lengths over the sleigh; a team drawn at least
    // 67 px long makes it (and its basket) well over 20 px tall.
    const size = await page.evaluate(() => window.__SANTA_MODEL__?.sizePx ?? 0);
    expect(size * 0.3).toBeGreaterThanOrEqual(20);
    expect(size).toBeCloseTo(300, 0);
  });

  test('Ježíšek gets hot cocoa from two angels, six hours earlier', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(IN_JEZISEK_DROP);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('bringer-jezisek').click();
    await expect(page.getByTestId('info-refreshment')).toHaveText('Hot cocoa air drop');
    await expect(map).toHaveAttribute('data-refreshment-overlay', /helper-angels-rope/);
    await expect(page.getByText('Mugs of hot cocoa')).toBeVisible();
  });

  test('the summary counts every mug', async ({ page, setJourneyTime }) => {
    await setJourneyTime(AFTER);
    await page.goto('./');
    await expect(page.getByTestId('summary-mugs')).toHaveText(String(times.length));
  });
});
