// Sleigh bells (specs/008, replacing the carols of specs/007), a world-sized gift count and
// falling gifts (specs/007).
import type { Page } from '@playwright/test';
import { expect, jumpClock, readSantaState, test } from './fixtures.ts';
import { digits } from './route.ts';

/** Mid-leg towards Khartoum over Africa (as in sleigh-model.spec.ts): in flight, over land. */
const OVER_LAND = '2026-12-24T22:27:30.000Z';
const BEFORE_DEPARTURE = '2026-12-24T08:00:00.000Z';
/** Parked in Khartoum (arrival 22:30:30Z, 20 s stop): the flurry of gifts and idle bells. */
const AT_KHARTOUM = '2026-12-24T22:30:33.000Z';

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
    await jumpClock(page, 5000);
    const after = await readSantaState(page);
    expect(after.stopsVisited).toBe(before.stopsVisited);
    expect(after.giftsDelivered).toBeGreaterThan(before.giftsDelivered);
    await expect
      .poll(async () => digits(await page.getByTestId('info-gifts').textContent()))
      .toBeGreaterThan(shownBefore);
  });
});

test.describe('sleigh bells (specs/008)', () => {
  test('stay silent until the first interaction, then ring, with no carol (FR-001, SC-007)', async ({
    page,
    setJourneyTime,
  }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const carols: string[] = [];
    page.on('request', (request) => {
      if (/carol|\/jingle-bells-[\w-]*\.mp3$|tannenbaum|wenceslas/i.test(request.url()))
        carols.push(request.url());
    });
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await expect.poll(async () => (await audio(page))?.unlocked).toBe(false);
    expect((await audio(page))?.playing).toBe(false);

    const bell = page.waitForResponse((r) => /soft-jingle-bells[^/]*\.mp3/.test(r.url()));
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.playing).toBe(true);
    expect((await audio(page))?.unlocked).toBe(true);
    // The sample is really fetched (same origin, so the CSP allows it) and decoded.
    expect((await bell).status()).toBe(200);
    await expect.poll(async () => (await audio(page))?.loaded).toBe(true);
    expect(errors.filter((text) => /autoplay|AudioContext|decode/i.test(text))).toEqual([]);
    expect(carols).toEqual([]);
  });

  test('ring in flight, faintly (specs/027 FR-012, FR-014)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(OVER_LAND);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.mode).toBe('flying');
    await expect.poll(async () => (await audio(page))?.loaded).toBe(true);
    // The first phrase starts at once; the pauses are checked in bellPattern.test.ts.
    await page.clock.runFor(100);
    await expect.poll(async () => (await audio(page))?.loops ?? 0).toBeGreaterThanOrEqual(1);
    expect((await audio(page))?.gain).toBeLessThanOrEqual(0.25);
  });

  test('get louder when zooming in towards Santa (specs/007 FR-010)', async ({
    page,
    setJourneyTime,
  }) => {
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
      await page.waitForTimeout(200);
    }
    await expect.poll(async () => (await audio(page))?.targetGain ?? 0).toBeGreaterThan(far);
  });

  test('turn off with the sound button, and stay off after a reload (FR-007, SC-003)', async ({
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

  test('are silent before departure (FR-005)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(BEFORE_DEPARTURE);
    await page.goto('./');
    await expect(page.getByTestId('app-ready')).toBeVisible();
    await page.keyboard.press('Shift');
    await page.clock.runFor(500);
    await expect.poll(async () => (await audio(page))?.unlocked).toBe(true);
    expect((await audio(page))?.playing).toBe(false);
    expect((await audio(page))?.mode).toBe('silent');
  });

  test('wait for events while Santa is parked at a stop (specs/027 FR-012)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(AT_KHARTOUM);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    await page.keyboard.press('Shift');
    await expect.poll(async () => (await audio(page))?.playing).toBe(true);
    expect((await audio(page))?.mode).toBe('parked');
  });
});

test('shows a Santa hat favicon that loads under the base path (FR-010, SC-006)', async ({
  page,
  request,
}) => {
  await page.goto('./');
  for (const selector of ['link[rel="icon"]', 'link[rel="apple-touch-icon"]']) {
    const href = await page.locator(selector).getAttribute('href');
    expect(href).toBeTruthy();
    const url = new URL(href ?? '', page.url()).toString();
    const response = await request.get(url);
    expect(response.status()).toBe(200);
  }
  expect(await page.locator('link[rel="icon"]').getAttribute('type')).toBe('image/svg+xml');
});

const gifts = (page: Page) =>
  page.evaluate(() => window.__SANTA_GIFTS__ ?? { active: 0, released: 0 });

/** Over the Pacific on the leg to Mata-Utu: in flight, over sea for about 3.5 minutes. */
const OVER_SEA = '2026-12-24T12:00:50.000Z';
/**
 * Early in the Apia stop (11:57:00-11:57:20Z), whose next leg heads straight out to sea. The page
 * clock also runs in real time while the globe loads, so this leaves about 15 s of margin.
 */
const AT_APIA = '2026-12-24T11:57:05.000Z';
const APIA_TAKE_OFF = Date.parse('2026-12-24T11:57:20.000Z');

/** Open the app at `iso` on the 3D globe with the sleigh team drawn. */
async function globeAt(page: Page, setJourneyTime: (iso: string) => Promise<void>, iso: string) {
  await setJourneyTime(iso);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
}

/**
 * Advance journey time in coarse jumps: one frame per step instead of one every 16 ms, which keeps
 * the 3D tests affordable on CI's software WebGL. Gifts are released on a grid of journey time, so
 * a jump releases the gifts it crosses (up to 4 per frame).
 */
async function jump(page: Page, ms: number, stepMs = 500) {
  for (let done = 0; done < ms; done += stepMs) {
    await page.clock.fastForward(Math.min(stepMs, ms - done));
  }
}

test.describe('falling gifts (US3)', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('drop from the sleigh at a stop in 3D, and vanish on the 2D map (FR-016, FR-021)', async ({
    page,
    setJourneyTime,
  }) => {
    await globeAt(page, setJourneyTime, AT_KHARTOUM);
    expect((await readSantaState(page)).phase).toBe('at-stop');
    await jump(page, 1500);
    await expect.poll(async () => (await gifts(page)).active).toBeGreaterThan(2);
    expect((await gifts(page)).released).toBeGreaterThan(2);
    await page.screenshot({ path: test.info().outputPath('gifts-at-stop.png') });

    await page.getByTestId('view-2d').click();
    await expect(page.getByTestId('map')).toHaveAttribute('data-view', '2d');
    await jump(page, 1000);
    await expect.poll(async () => (await gifts(page)).active).toBe(0);
  });

  test('trickle over land in flight (FR-016)', async ({ page, setJourneyTime }) => {
    await globeAt(page, setJourneyTime, OVER_LAND);
    expect((await readSantaState(page)).overLand).toBe(true);
    await jump(page, 3000);
    await expect.poll(async () => (await gifts(page)).released).toBeGreaterThan(0);
  });

  test('fade out once Santa leaves a stop for the open sea (FR-016, FR-017)', async ({
    page,
    setJourneyTime,
  }) => {
    await globeAt(page, setJourneyTime, AT_APIA);
    const parked = await readSantaState(page);
    expect(parked.phase, 'still parked in Apia after loading').toBe('at-stop');
    await jump(page, 1500);
    await expect.poll(async () => (await gifts(page)).active).toBeGreaterThan(0);
    // Take off (11:57:20Z) and clear the coast within half a second.
    const now = (await readSantaState(page)).nowUtc;
    await jump(page, APIA_TAKE_OFF - now + 2000, 1000);
    const out = await readSantaState(page);
    expect(out.phase).toBe('in-flight');
    expect(out.overLand).toBe(false);
    const released = (await gifts(page)).released;
    await jump(page, 3500, 1000);
    await expect.poll(async () => (await gifts(page)).active).toBe(0);
    expect((await gifts(page)).released).toBe(released);
    await expect(page.getByTestId('map')).toHaveAttribute('data-santa-model-shown', 'true');
  });

  test('do not start over the sea (FR-016)', async ({ page, setJourneyTime }) => {
    await globeAt(page, setJourneyTime, OVER_SEA);
    const state = await readSantaState(page);
    expect(state.phase).toBe('in-flight');
    expect(state.overLand).toBe(false);
    await jump(page, 3000, 1000);
    expect((await gifts(page)).released).toBe(0);
    expect((await gifts(page)).active).toBe(0);
  });
});
