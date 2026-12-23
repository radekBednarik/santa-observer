import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// specs/009-fix-tab-return-freeze: leaving the tab and coming back must never leave the
// animations frozen (the low-quality still pose) until a reload. Frames are stepped on
// Playwright's fake clock, so every frame interval is exact whatever the machine (research R3).
const MID_LEG = '2026-12-24T22:27:30.000Z';
/** Faster than the monitor's 24 fps limit. */
const HEALTHY_MS = 33;
/** Slower than the monitor's 24 fps limit. */
const SLOW_MS = 100;

/** Stop real time; from here on only `frames` moves the page clock. */
async function pauseClock(page: Page) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}

/** Run animation frames `stepMs` apart for `totalMs` of page time, one frame per step. */
async function frames(page: Page, stepMs: number, totalMs: number) {
  for (let t = 0; t < totalMs; t += stepMs) await page.clock.fastForward(stepMs);
}

/** Switching tabs: the browser hides the page, then shows it again. */
async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((isHidden) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (isHidden ? 'hidden' : 'visible'),
    });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test.describe('returning to the tab', () => {
  // Software WebGL in headless browsers: a smaller view keeps the globe responsive.
  test.use({ viewport: { width: 960, height: 600 }, judgeFrames: true });
  test.slow();

  test('a busy return keeps full quality (US1, FR-001, SC-001)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MID_LEG);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await pauseClock(page);
    // Past the load-time warm-up, so the window after the return would be judged.
    await frames(page, HEALTHY_MS, 6000);

    await setHidden(page, true);
    await setHidden(page, false);
    // The map catches up after the return: slow frames for longer than one window.
    await frames(page, SLOW_MS, 6000);
    await expect(map).toHaveAttribute('data-quality', 'high');
  });

  test('a return brings a frozen 3D team back to life (US2, FR-002, SC-002)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MID_LEG);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await pauseClock(page);
    // Slow for a warm-up and a judged window: the device is judged slow, the team holds still.
    await frames(page, SLOW_MS, 11_000);
    await expect(map).toHaveAttribute('data-quality', 'low');
    await frames(page, SLOW_MS, 300);
    await expect(map).toHaveAttribute('data-model-animated', 'false');

    await setHidden(page, true);
    await setHidden(page, false);
    await expect(map).toHaveAttribute('data-quality', 'high');
    await frames(page, HEALTHY_MS, 300);
    await expect(map).toHaveAttribute('data-model-animated', 'true');
  });
});
