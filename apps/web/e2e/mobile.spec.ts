import { expect, test } from './fixtures.ts';
import { tappableStop } from './tappable.ts';

// FR-019: usable on a 360 px wide phone in portrait, without horizontal scrolling.
test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

test('fits a 360 px portrait phone with the panel as a bottom sheet', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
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
  // The widest phones that still share the second row (specs/013: the guide's "?" joins it).
  { width: 412, height: 915 },
  { width: 740, height: 360 },
]) {
  test.describe(`${String(viewport.width)}x${String(viewport.height)}`, () => {
    // Set per describe: resizing at runtime under mobile emulation stalls in Firefox.
    test.use({ viewport });
    test(`stop details stay closable on a ${String(viewport.width)}x${String(viewport.height)} phone`, async ({
      page,
      setJourneyTime,
    }) => {
      await setJourneyTime('2026-12-24T22:27:30.000Z');
      await page.goto('./');
      await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();

      // Following keeps Santa centred at the initial zoom (1.4): tap a visible stop.
      const point = await tappableStop(page, viewport);
      await page.mouse.click(point.x, point.y);
      const details = page.getByTestId('stop-details');
      await expect(details).toBeVisible();

      const close = await details
        .getByRole('button', { name: /close stop details/i })
        .boundingBox();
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
  });
}

// Landscape phone with notices showing: the selected stop's card stays readable on top of the
// notices and ends above the attribution.
test.describe('740x360 with notices', () => {
  test.use({ viewport: { width: 740, height: 360 } });
  test('stop details stay readable over notices on a 740x360 phone', async ({ page }) => {
    const viewport = { width: 740, height: 360 };
    await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
    await page.route('**/api/time', (route) => route.fulfill({ status: 503, body: '' }));
    await page.clock.install({ time: Date.parse('2026-12-24T22:27:30.000Z') });
    await page.goto('./');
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
});

// specs/005: with the globe shown, the camera controls fit the phone rows without overlapping
// (360 px is the narrowest supported width, FR-019).
for (const viewport of [
  { width: 360, height: 740 },
  { width: 740, height: 360 },
]) {
  test.describe(`globe controls ${String(viewport.width)}x${String(viewport.height)}`, () => {
    test.use({ viewport });
    test('Follow, Behind Santa, Music, Sound and the compass fit beside the other controls', async ({
      page,
      setJourneyTime,
    }) => {
      await setJourneyTime('2026-12-24T22:27:30.000Z');
      await page.goto('./');
      await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
      await page.getByTestId('view-3d').click();
      await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
      await expect(page.getByTestId('compass-button')).toBeVisible();

      const selectors = [
        '.view-toggle',
        '.basemap-toggle',
        '.bringer-toggle',
        '.my-location .pill-row',
        '[data-testid="follow-button"]',
        '[data-testid="chase-button"]',
        '[data-testid="music-button"]',
        '[data-testid="sound-button"]',
        '[data-testid="snow-button"]',
        '[data-testid="compass-button"]',
      ];
      const boxes = [];
      for (const selector of selectors) {
        const box = await page.locator(selector).first().boundingBox();
        if (!box) throw new Error(`${selector} not laid out`);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        boxes.push({ selector, box });
      }
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          const overlap =
            a.box.x < b.box.x + b.box.width &&
            b.box.x < a.box.x + a.box.width &&
            a.box.y < b.box.y + b.box.height &&
            b.box.y < a.box.y + a.box.height;
          expect(overlap, `${a.selector} overlaps ${b.selector}`).toBe(false);
        }
      }
      await expect(page.getByTestId('chase-button')).toHaveAccessibleName('Behind Santa');
    });
  });
}
