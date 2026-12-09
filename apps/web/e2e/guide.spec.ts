import type { Page } from '@playwright/test';
import { expect, GUIDE_KEY, GUIDE_VERSION, test } from './fixtures.ts';
import { tappableStop } from './tappable.ts';

// specs/013-first-visit-guide (contracts/guide-ui.md): the how-to-use guide on a first visit,
// remembered after any close, and reopened from "How to use".
test.use({ guideSeen: false });

const MID_LEG = '2026-12-24T22:27:30.000Z';
const BEFORE_DEPARTURE = '2026-12-20T12:00:00.000Z';

async function open(page: Page, setJourneyTime: (iso: string) => Promise<void>, iso = MID_LEG) {
  await setJourneyTime(iso);
  await page.goto('./');
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
}

const guide = (page: Page) => page.getByTestId('guide');

/** The dialog hides at once; its `close` event, which remembers the version, follows as a task. */
async function expectSeen(page: Page) {
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), GUIDE_KEY))
    .toBe(GUIDE_VERSION);
}

test('opens on a first visit, steps through its pages and stays closed after Done', async ({
  page,
  setJourneyTime,
}) => {
  await open(page, setJourneyTime);
  await expect(guide(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Welcome' })).toBeVisible();
  await expect(page.getByTestId('guide-progress')).toHaveText('1 of 5');
  await expect(page.getByTestId('guide-back')).toHaveCount(0);
  // The welcome page describes the live journey panel.
  await expect(guide(page)).toContainText('next stop');

  for (const title of ['Moving the map', 'Following Santa', 'Your stop', 'Settings']) {
    await page.getByTestId('guide-next').click();
    await expect(page.getByRole('heading', { name: title })).toBeFocused();
  }
  await expect(page.getByTestId('guide-progress')).toHaveText('5 of 5');
  await page.getByTestId('guide-done').click();
  await expect(guide(page)).toBeHidden();
  await expectSeen(page);

  await page.reload();
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await expect(guide(page)).toBeHidden();
});

test('Esc counts as seen', async ({ page, setJourneyTime }) => {
  await open(page, setJourneyTime);
  await expect(guide(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(guide(page)).toBeHidden();
  await expectSeen(page);
  await page.reload();
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await expect(guide(page)).toBeHidden();
});

test('"How to use" reopens it on the first page and gets focus back', async ({
  page,
  setJourneyTime,
}) => {
  await open(page, setJourneyTime);
  await page.getByTestId('guide-close').click();
  await expect(guide(page)).toBeHidden();

  const button = page.getByRole('button', { name: 'How to use' });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByTestId('guide-progress')).toHaveText('1 of 5');
  await page.getByTestId('guide-next').click();
  await page.getByRole('button', { name: 'Close guide' }).click();
  await expect(guide(page)).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await expect(page.getByTestId('guide-progress')).toHaveText('1 of 5');
});

test('Esc closes only the guide, not the stop details under it', async ({
  page,
  setJourneyTime,
}) => {
  await open(page, setJourneyTime);
  await page.keyboard.press('Escape');
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const point = await tappableStop(page, viewport);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByTestId('stop-details')).toBeVisible();
  await page.getByTestId('guide-open').click();
  await page.keyboard.press('Escape');
  await expect(guide(page)).toBeHidden();
  await expect(page.getByTestId('stop-details')).toBeVisible();
});

test('speaks of Ježíšek when he is chosen', async ({ page, setJourneyTime }) => {
  await open(page, setJourneyTime);
  await page.keyboard.press('Escape');
  await page.getByTestId('bringer-jezisek').click();
  await page.getByTestId('guide-open').click();
  await page.getByTestId('guide-next').click();
  await page.getByTestId('guide-next').click();
  await expect(page.getByRole('dialog', { name: 'Following Ježíšek' })).toBeVisible();
  await expect(guide(page)).toContainText('Behind Ježíšek');
  await expect(guide(page)).not.toContainText('Santa');
});

test('before departure: the countdown and Watch preview; in a preview: its controls', async ({
  page,
  setJourneyTime,
}) => {
  await open(page, setJourneyTime, BEFORE_DEPARTURE);
  await expect(guide(page)).toContainText('countdown');
  await expect(guide(page)).toContainText('Watch preview');
  await page.keyboard.press('Escape');

  await page.getByTestId('preview-start').click();
  await expect(page.getByTestId('preview-banner')).toBeVisible();
  await page.getByTestId('guide-open').click();
  await expect(page.getByTestId('guide-progress')).toHaveText('1 of 6');
  await expect(guide(page)).not.toContainText('Watch preview');
  for (let i = 0; i < 5; i++) await page.getByTestId('guide-next').click();
  await expect(page.getByRole('dialog', { name: 'Preview' })).toBeVisible();
  await expect(guide(page)).toContainText('1x, 60x and 600x');
  await expect(guide(page)).toContainText('Exit preview');
});

test.describe('on a 360 px phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test('uses touch words and a round "?" that fits beside About', async ({
    page,
    setJourneyTime,
  }) => {
    await open(page, setJourneyTime);
    await page.getByTestId('guide-next').tap();
    await expect(guide(page)).toContainText('pinch');
    await expect(guide(page)).not.toContainText('click');
    const dialogBox = await guide(page).boundingBox();
    expect((dialogBox?.x ?? -1) >= 0 && (dialogBox?.x ?? 0) + (dialogBox?.width ?? 0) <= 360).toBe(
      true,
    );
    await page.getByTestId('guide-close').tap();

    const button = page.getByRole('button', { name: 'How to use' });
    await expect(button).toBeVisible();
    await expect(button).toHaveText('?', { useInnerText: true });
    const about = await page.getByTestId('about-open').boundingBox();
    const box = await button.boundingBox();
    if (!about || !box) throw new Error('missing buttons');
    expect(box.x).toBeGreaterThanOrEqual(about.x + about.width);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
