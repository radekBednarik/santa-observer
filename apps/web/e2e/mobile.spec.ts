import { expect, readSantaState, test } from './fixtures.ts';
import { screenPoint } from './mercator.ts';
import { route } from './route.ts';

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

// The stop-details close button must not be covered by the follow button on phones.
for (const viewport of [
  { width: 360, height: 740 },
  { width: 740, height: 360 },
]) {
  test(`stop details stay closable on a ${String(viewport.width)}x${String(viewport.height)} phone`, async ({
    page,
    setJourneyTime,
  }) => {
    await page.setViewportSize(viewport);
    await setJourneyTime('2026-12-24T22:27:30.000Z');
    await page.goto('/');
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();

    // Following keeps Santa centred at the initial zoom (1.4). Tap the stop nearest the centre
    // that lies in the free map area (below the follow button, above the sheet).
    const state = await readSantaState(page);
    const sheet = await page.getByTestId('info-panel').boundingBox();
    const freeBottom = (sheet?.y ?? viewport.height) - 16;
    const candidates = route.stops
      .map((stop) => screenPoint(stop, state.position, 1.4, viewport))
      .filter((p) => p.x > 16 && p.x < viewport.width - 16 && p.y > 64 && p.y < freeBottom)
      .sort(
        (a, b) =>
          Math.hypot(a.x - viewport.width / 2, a.y - viewport.height / 2) -
          Math.hypot(b.x - viewport.width / 2, b.y - viewport.height / 2),
      );
    const point = candidates[0];
    if (!point) throw new Error('no stop visible in the free map area');
    await page.mouse.click(point.x, point.y);
    const details = page.getByTestId('stop-details');
    await expect(details).toBeVisible();

    const close = await details.getByRole('button', { name: /close stop details/i }).boundingBox();
    if (!close) throw new Error('no close button');
    const topmost = await page.evaluate(
      ({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        return (
          element?.getAttribute('aria-label') ??
          element?.closest('[data-testid]')?.getAttribute('data-testid')
        );
      },
      { x: close.x + close.width / 2, y: close.y + close.height / 2 },
    );
    expect(topmost).toBe('Close stop details');
    await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
    await expect(details).toHaveCount(0);
  });
}
