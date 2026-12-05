import { expect, test } from './fixtures.ts';

// FR-019: usable on a 360 px wide phone in portrait, without horizontal scrolling.
test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

test('fits a 360 px portrait phone with the panel as a bottom sheet', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('/');
  await santaState();
  const panel = page.getByTestId('info-panel');
  await expect(panel).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  const box = await panel.boundingBox();
  expect(box?.x).toBe(0);
  expect(box?.width).toBe(360);
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(740); // docked at the bottom

  // The map attribution must stay readable above the sheet, not cover it.
  const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
  expect((attribution?.y ?? 0) + (attribution?.height ?? 0)).toBeLessThanOrEqual((box?.y ?? 0) + 1);

  // The follow button must be on screen and not covered by anything (e.g. the attribution).
  const button = await page.getByTestId('follow-button').boundingBox();
  if (!button) throw new Error('no follow button');
  expect(button.x + button.width).toBeLessThanOrEqual(360);
  expect(button.y + button.height).toBeLessThanOrEqual(box?.y ?? 0);
  const topmost = await page.evaluate(
    ({ x, y }) =>
      document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'),
    { x: button.x + button.width / 2, y: button.y + button.height / 2 },
  );
  expect(topmost).toBe('follow-button');
});
