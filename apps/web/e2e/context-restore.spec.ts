import type { Page } from '@playwright/test';
import { expect, jumpClock, test } from './fixtures.ts';

// specs/010-webgl-context-restore: the browser may take the map's WebGL context away (memory
// pressure, GPU reset, background tabs) and give it back. The standard WEBGL_lose_context
// extension goes through the same path as a real loss; outcomes are asserted as page state.
const MID_LEG = '2026-12-24T22:27:30.000Z';

declare global {
  interface Window {
    __TEST_LOSE_CONTEXT__?: WEBGL_lose_context;
  }
}

async function loseContext(page: Page) {
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.maplibregl-canvas');
    const ext = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!ext) throw new Error('WEBGL_lose_context unavailable');
    window.__TEST_LOSE_CONTEXT__ = ext;
    ext.loseContext();
  });
}

async function restoreContext(page: Page) {
  await page.evaluate(() => {
    window.__TEST_LOSE_CONTEXT__?.restoreContext();
  });
}

test.describe('after the browser resets the map graphics', () => {
  // Software WebGL in headless browsers: a smaller view keeps the globe responsive.
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('the 3D team comes back (US1, FR-001..FR-003, FR-005, SC-001, SC-003)', async ({
    page,
    setJourneyTime,
  }) => {
    const frameErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && message.text().includes('Frame update failed')) {
        frameErrors.push(message.text());
      }
    });
    await setJourneyTime(MID_LEG);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-santa-icon', 'hidden');

    await loseContext(page);
    await expect(map).not.toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-santa-model', 'idle');
    await expect(map).not.toHaveAttribute('data-santa-model-shown', 'true');
    // Frames keep running while the context is gone; none may try (and fail) to update the map.
    await page.clock.runFor(1000);
    expect(frameErrors).toEqual([]);

    await restoreContext(page);
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await expect(map).toHaveAttribute('data-santa-icon', 'hidden');
    await expect(map).toHaveAttribute('data-model-animated', 'true');
    const pose = () => page.evaluate(() => window.__SANTA_MODEL__?.pose);
    const first = await pose();
    await page.clock.runFor(500);
    await expect.poll(pose).not.toBe(first);
    expect(frameErrors).toEqual([]);
  });

  test('the journey wiring and settings come back, also after a second loss (US2, FR-004, FR-006, SC-002)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MID_LEG);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('basemap-satellite').click();
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    const nextStop = await map.getAttribute('data-next-stop');
    expect(nextStop).not.toBeNull();

    await loseContext(page);
    await expect(map).not.toHaveAttribute('data-journey-ready', 'true');
    await restoreContext(page);
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-view', '2d');
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    await expect(map).toHaveAttribute('data-santa-icon', 'visible');
    // The new updater marks the next stop again (feature state does not survive the loss).
    await expect(map).toHaveAttribute('data-next-stop', nextStop ?? '');
    const drawn = () => page.evaluate(() => window.__SANTA_RENDERED__?.join(','));
    const before = await drawn();
    await jumpClock(page, 2000);
    await expect.poll(drawn).not.toBe(before);

    // A second loss in the same visit, with a switch to the globe while the graphics are gone:
    // after the restore the chosen view is shown and its 3D team is built (FR-006, Edge Cases).
    await loseContext(page);
    await expect(map).not.toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await restoreContext(page);
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-view', '3d');
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-santa-icon', 'hidden');
  });
});
