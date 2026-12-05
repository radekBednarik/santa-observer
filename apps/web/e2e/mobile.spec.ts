import type { Page } from '@playwright/test';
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

/** Screen point of a stop that is visible and tappable: not under the sheet, buttons or notices. */
async function tappableStop(page: Page, viewport: { width: number; height: number }) {
  const state = await readSantaState(page);
  const sheet = await page.getByTestId('info-panel').boundingBox();
  const blockers = (
    await Promise.all((await page.locator('.notice').all()).map((notice) => notice.boundingBox()))
  ).filter((box) => box !== null);
  const freeBottom = (sheet?.y ?? viewport.height) - 16;
  const blocked = (p: { x: number; y: number }) =>
    blockers.some(
      (b) =>
        p.x > b.x - 16 && p.x < b.x + b.width + 16 && p.y > b.y - 16 && p.y < b.y + b.height + 16,
    );
  const point = route.stops
    .map((stop) => screenPoint(stop, state.position, 1.4, viewport))
    .filter(
      (p) => p.x > 16 && p.x < viewport.width - 16 && p.y > 64 && p.y < freeBottom && !blocked(p),
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - viewport.width / 2, a.y - viewport.height / 2) -
        Math.hypot(b.x - viewport.width / 2, b.y - viewport.height / 2),
    )[0];
  if (!point) throw new Error('no tappable stop in the free map area');
  return point;
}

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

    // Following keeps Santa centred at the initial zoom (1.4): tap a visible stop.
    const point = await tappableStop(page, viewport);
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

    // The card ends above the map attribution (tiles load here, so the attribution is shown).
    const card = await details.boundingBox();
    const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
    expect(attribution).not.toBeNull();
    expect((card?.y ?? 0) + (card?.height ?? 0)).toBeLessThanOrEqual((attribution?.y ?? 0) + 1);
    await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
    await expect(details).toHaveCount(0);
  });
}

// Landscape phone with notices showing: the selected stop's card stays readable on top of the
// notices and ends above the attribution.
test('stop details stay readable over notices on a 740x360 phone', async ({ page }) => {
  const viewport = { width: 740, height: 360 };
  await page.setViewportSize(viewport);
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await page.route('**/api/time', (route) => route.fulfill({ status: 503, body: '' }));
  await page.clock.install({ time: Date.parse('2026-12-24T22:27:30.000Z') });
  await page.goto('/');
  await expect(page.getByTestId('notice-map')).toBeVisible();
  await expect(page.getByTestId('notice-time')).toBeVisible();
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();

  const point = await tappableStop(page, viewport);
  await page.mouse.click(point.x, point.y);
  const details = page.getByTestId('stop-details');
  await expect(details).toBeVisible();

  const heading = await details.getByRole('heading').boundingBox();
  if (!heading) throw new Error('no heading');
  const topmost = await page.evaluate(
    ({ x, y }) =>
      document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'),
    { x: heading.x + 10, y: heading.y + heading.height / 2 },
  );
  expect(topmost).toBe('stop-details');

  // With tiles blocked the source (and its attribution) never loads; when an attribution is
  // shown, the card must end above it.
  const card = await details.boundingBox();
  const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
  if (attribution) {
    expect((card?.y ?? 0) + (card?.height ?? 0)).toBeLessThanOrEqual(attribution.y + 1);
  }
});
