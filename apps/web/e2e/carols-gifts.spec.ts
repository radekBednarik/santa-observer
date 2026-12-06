// Carols, a world-sized gift count and falling gifts (specs/007).
import type { Page } from '@playwright/test';
import { expect, readSantaState, test } from './fixtures.ts';
import { digits } from './route.ts';

/** Mid-leg towards Khartoum over Africa (as in sleigh-model.spec.ts): in flight, over land. */
const OVER_LAND = '2026-12-24T22:27:30.000Z';
const BEFORE_DEPARTURE = '2026-12-24T08:00:00.000Z';

const audio = (page: Page) => page.evaluate(() => window.__SANTA_AUDIO__);

test.describe('world-sized gift count (US1)', () => {
  test('climbs over land between stops, without an arrival (FR-004)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    const before = await readSantaState(page);
    expect(before.phase).toBe('in-flight');
    expect(before.overLand).toBe(true);
    const shownBefore = digits(await page.getByTestId('info-gifts').textContent());
    await page.clock.runFor(5000);
    const after = await readSantaState(page);
    expect(after.stopsVisited).toBe(before.stopsVisited);
    expect(after.giftsDelivered).toBeGreaterThan(before.giftsDelivered);
    await expect
      .poll(async () => digits(await page.getByTestId('info-gifts').textContent()))
      .toBeGreaterThan(shownBefore);
  });
});

test.describe('carols (US2)', () => {
  test('stay silent until the first interaction, then play (FR-008, SC-008)', async ({
    page,
    browserName,
    setJourneyTime,
  }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await expect.poll(async () => (await audio(page))?.unlocked).toBe(false);
    expect((await audio(page))?.playing).toBe(false);

    const carol = page.waitForResponse((r) => /jingle-bells[^/]*\.mp3/.test(r.url()));
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.playing).toBe(true);
    expect((await audio(page))?.unlocked).toBe(true);
    // The first carol is really fetched (same origin, so the CSP allows it). WebKit's media
    // loader reports its responses to Playwright with status 0.
    const ok = browserName === 'webkit' ? [0, 200, 206] : [200, 206];
    expect(ok).toContain((await carol).status());
    expect(errors.filter((text) => /autoplay|AudioContext|play\(\)/i.test(text))).toEqual([]);
  });

  test('get louder when zooming in towards Santa (FR-010)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.playing).toBe(true);
    const far = (await audio(page))?.targetGain ?? Number.NaN;

    const box = await page.getByTestId('map').boundingBox();
    if (!box) throw new Error('no map');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, -400);
      await page.clock.runFor(300);
    }
    await expect.poll(async () => (await audio(page))?.targetGain ?? 0).toBeGreaterThan(far);
  });

  test('turn off with the sound button, and stay off after a reload (FR-009, SC-004)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    const button = page.getByTestId('sound-button');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await audio(page))?.playing).toBe(false);
    expect((await audio(page))?.unlocked).toBe(true);

    await page.reload();
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await expect(page.getByTestId('sound-button')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.unlocked).toBe(true);
    await page.clock.runFor(500);
    expect((await audio(page))?.playing).toBe(false);
  });

  test('do not play before departure (FR-013)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(BEFORE_DEPARTURE);
    await page.goto('./');
    await expect(page.getByTestId('app-ready')).toBeVisible();
    await page.keyboard.press('Shift');
    await page.clock.runFor(500);
    await expect.poll(async () => (await audio(page))?.unlocked).toBe(true);
    expect((await audio(page))?.playing).toBe(false);
  });
});
