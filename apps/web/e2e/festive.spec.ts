import type { Page } from '@playwright/test';
import { expect, readSantaState, test } from './fixtures.ts';

// specs/011-festive-enhancements (contracts/ui-and-prefs.md). Mid-leg towards Khartoum, as in
// the other specs: many cities are visited by then.
const MID_LEG = '2026-12-24T22:27:30.000Z';

async function open(page: Page, setJourneyTime: (iso: string) => Promise<void>) {
  await setJourneyTime(MID_LEG);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  return map;
}

test.describe('gifts on visited cities and the built sleigh (US1, US2)', () => {
  // Software WebGL in headless browsers: a smaller view keeps the globe responsive.
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('marks every visited city with a gift in 2D, and with 3D gifts on the globe', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open(page, setJourneyTime);
    const state = await readSantaState(page);
    expect(state.stopsVisited).toBeGreaterThan(0);
    await expect(map).toHaveAttribute('data-visited-gifts', String(state.stopsVisited));
    await expect(map).toHaveAttribute('data-flat-gifts', 'visible');

    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-flat-gifts', 'hidden');
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_GIFTS_3D__?.shown ?? 0))
      .toBeGreaterThan(0);
    // The sleigh is built, with Santa seated, his reins and the sack (FR-008 to FR-011).
    const parts = await page.evaluate(() => window.__SANTA_MODEL_PARTS__ ?? []);
    expect(parts).toEqual(
      expect.arrayContaining(['sleigh-body', 'runners', 'bench', 'santa', 'reins', 'sack']),
    );
  });
});

test.describe('Christmas-lights trail (US3)', () => {
  test('animates the lights normally', async ({ page, setJourneyTime }) => {
    const map = await open(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-lights-still', 'false');
    await expect(map).toHaveAttribute('data-lights-step', /^\d+$/);
  });

  test('holds the lights still under reduced motion (FR-019)', async ({ page, setJourneyTime }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const map = await open(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-lights-still', 'true');
  });
});

test.describe('festive interface (US4)', () => {
  test.use({ firstVisit: true });

  test('lets snow fall on a first visit, and remembers when it is turned off', async ({
    page,
    setJourneyTime,
  }) => {
    await open(page, setJourneyTime);
    const snowfall = page.getByTestId('snowfall');
    const button = page.getByTestId('snow-button');
    await expect(snowfall).toHaveAttribute('data-snow', 'on');
    await expect(button).toHaveAttribute('aria-pressed', 'true');

    // Controls still work under the snow (FR-025).
    const follow = page.getByTestId('follow-button');
    const before = await follow.getAttribute('aria-pressed');
    await follow.click();
    await expect(follow).not.toHaveAttribute('aria-pressed', before ?? '');

    await button.click();
    await expect(snowfall).toHaveAttribute('data-snow', 'off');
    await page.reload();
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await expect(page.getByTestId('snow-button')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('snowfall')).toHaveAttribute('data-snow', 'off');
    // The reload's time request may still be answered by the route as the test ends.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('stops the snow under reduced motion, keeping the switch on (FR-027)', async ({
    page,
    setJourneyTime,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, setJourneyTime);
    await expect(page.getByTestId('snowfall')).toHaveAttribute('data-snow', 'off');
    await expect(page.getByTestId('snow-button')).toHaveAttribute('aria-pressed', 'true');
  });

  test('writes headings in the festive typeface (FR-022)', async ({ page, setJourneyTime }) => {
    await open(page, setJourneyTime);
    const headline = page.locator('.info-headline').first();
    await expect(headline).toBeVisible();
    const family = await headline.evaluate((element) => getComputedStyle(element).fontFamily);
    expect(family).toContain('Mountains of Christmas');
    await expect
      .poll(() => page.evaluate(() => document.fonts.check('700 16px "Mountains of Christmas"')))
      .toBe(true);
  });
});

test.describe('snowflake switch on a 360 px phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test('overlaps none of the other controls in 2D or 3D', async ({ page, setJourneyTime }) => {
    await open(page, setJourneyTime);
    for (const view of ['2d', '3d'] as const) {
      await page.getByTestId(`view-${view}`).click();
      await expect(page.getByTestId('map')).toHaveAttribute('data-view', view);
      const overlaps = await page.evaluate(() => {
        const snow = document.querySelector('.snow-button')?.getBoundingClientRect();
        if (!snow) return ['no snow button'];
        const others = [
          '.basemap-toggle',
          '.sound-button:not(.music-button)',
          '.music-button',
          '.compass-button',
          '.chase-button',
          '.follow-button',
          '.view-toggle',
          '.my-location',
        ];
        return others.filter((selector) => {
          const r = document.querySelector(selector)?.getBoundingClientRect();
          return (
            r !== undefined &&
            r.left < snow.right &&
            snow.left < r.right &&
            r.top < snow.bottom &&
            snow.top < r.bottom
          );
        });
      });
      expect(overlaps).toEqual([]);
    }
  });
});
