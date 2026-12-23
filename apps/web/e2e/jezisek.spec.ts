import type { Page } from '@playwright/test';
import { bringerRoute, getJourneyState } from '@santa/core';
import { expect, readSantaState, test } from './fixtures.ts';
import { journeyRoute } from './route.ts';

// specs/012-jezisek-mode (contracts/ui-and-prefs.md). Mid-night for both gift-bringers: Santa is
// on his way to Khartoum, Ježíšek (6 hours further on his own night) far to the west.
const MID_LEG = '2026-12-24T22:27:30.000Z';
const jezisekRoute = bringerRoute(journeyRoute, 'jezisek');

async function open(page: Page, setJourneyTime: (iso: string) => Promise<void>) {
  await setJourneyTime(MID_LEG);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  return map;
}

const choose = (page: Page, bringer: 'santa' | 'jezisek') =>
  page.getByTestId(`bringer-${bringer}`).click();

test.describe('choosing the gift-bringer (US1, US2)', () => {
  test.describe('first visit', () => {
    test.use({ firstVisit: true });

    test('shows Santa', async ({ page, setJourneyTime }) => {
      const map = await open(page, setJourneyTime);
      await expect(page.getByRole('radiogroup', { name: 'Gift-bringer' })).toBeVisible();
      await expect(page.getByTestId('bringer-santa')).toHaveAttribute('aria-checked', 'true');
      await expect(map).toHaveAttribute('data-bringer', 'santa');
      await expect(page.locator('html')).toHaveAttribute('data-bringer', 'santa');
    });
  });

  test('switches to Ježíšek on his own evening schedule, and remembers it', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open(page, setJourneyTime);
    await choose(page, 'jezisek');
    await expect(page.getByTestId('bringer-jezisek')).toHaveAttribute('aria-checked', 'true');
    await expect(map).toHaveAttribute('data-bringer', 'jezisek');
    await expect(map).toHaveAttribute('data-trail', 'stardust');
    await expect(page.locator('html')).toHaveAttribute('data-bringer', 'jezisek');
    await expect(page.getByTestId('follow-button')).toContainText('Follow Ježíšek');
    expect(await page.evaluate(() => window.__SANTA_BRINGER__)).toBe('jezisek');

    // His state is the journey of his derived route at the same instant (6 h ahead of Santa's).
    await expect
      .poll(async () => {
        const state = await readSantaState(page);
        const expected = getJourneyState(jezisekRoute, state.year, state.nowUtc);
        return state.lastStopIndex === expected.lastStopIndex;
      })
      .toBe(true);
    const state = await readSantaState(page);
    const santa = getJourneyState(journeyRoute, state.year, state.nowUtc);
    expect(state.lastStopIndex).toBeGreaterThan(santa.lastStopIndex);

    await page.reload();
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-bringer', 'jezisek');
    await expect(page.getByTestId('bringer-jezisek')).toHaveAttribute('aria-checked', 'true');

    await choose(page, 'santa');
    await expect(map).toHaveAttribute('data-bringer', 'santa');
    await expect(map).toHaveAttribute('data-trail', 'lights');
    await expect(page.getByTestId('follow-button')).toContainText('Follow Santa');
    await expect
      .poll(async () => {
        const now = await readSantaState(page);
        return (
          now.lastStopIndex === getJourneyState(journeyRoute, now.year, now.nowUtc).lastStopIndex
        );
      })
      .toBe(true);
  });

  test('names his bell on the sound button', async ({ page, setJourneyTime }) => {
    await open(page, setJourneyTime);
    await choose(page, 'jezisek');
    await expect(page.getByTestId('sound-button')).toHaveAttribute('title', 'Bell and effects on');
    await choose(page, 'santa');
    await expect(page.getByTestId('sound-button')).toHaveAttribute(
      'title',
      'Sleigh bells and effects on',
    );
  });
});

test.describe('Ježíšek in the 3D globe (US3)', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('shows the child in light with two angels instead of the sleigh', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open(page, setJourneyTime);
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await choose(page, 'jezisek');
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_MODEL_PARTS__ ?? []))
      .toEqual(['child', 'robe', 'halo', 'cloud', 'angel-left', 'angel-right', 'glow']);
    await choose(page, 'santa');
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_MODEL_PARTS__ ?? []))
      .toEqual(expect.arrayContaining(['sleigh-body', 'santa', 'sack']));
  });
});
