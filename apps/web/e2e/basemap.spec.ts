import type { Page } from '@playwright/test';
import { expect, IMAGERY_ATTRIBUTION, IMAGERY_ORIGIN, readSantaState, test } from './fixtures.ts';
import { overlaps, tappableStop, topmostAt } from './tappable.ts';

// specs/004: night map / satellite basemap. Imagery is stubbed by the fixture (no network). The
// journey starts mid-leg (22:27:30) so no arrival happens during a test (see live-2d.spec.ts).
const MID_LEG = '2026-12-24T22:27:30.000Z';

/** Count imagery tile requests from now on. */
function countImagery(page: Page) {
  const counter = { requests: 0 };
  page.on('request', (request) => {
    if (request.url().startsWith(IMAGERY_ORIGIN)) counter.requests++;
  });
  return counter;
}

async function openAt(page: Page, view: '2d' | '3d') {
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  if (view === '3d') {
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
  }
  return map;
}

const attribution = (page: Page) => page.locator('.maplibregl-ctrl-attrib');

test.describe('basemap switch (US1)', () => {
  test('the globe switches to satellite imagery and back, leaving the journey as it was', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MID_LEG);
    const imagery = countImagery(page);
    const map = await openAt(page, '3d');

    // Night map by default; it downloads no imagery (FR-007).
    await expect(map).toHaveAttribute('data-basemap', 'night');
    await expect(page.getByTestId('basemap-night')).toHaveAttribute('aria-pressed', 'true');
    expect(imagery.requests).toBe(0);

    const before = await readSantaState(page);
    const follow = await page.getByTestId('follow-button').getAttribute('aria-pressed');

    await page.getByTestId('basemap-satellite').click();
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    await expect(page.getByTestId('basemap-satellite')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('basemap-night')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => imagery.requests).toBeGreaterThan(0);
    // The imagery is credited while it is shown (FR-010).
    await expect(attribution(page)).toContainText(IMAGERY_ATTRIBUTION);

    // FR-004: same view, follow mode and journey.
    await expect(map).toHaveAttribute('data-view', '3d');
    expect(await page.getByTestId('follow-button').getAttribute('aria-pressed')).toBe(follow);
    const after = await readSantaState(page);
    expect(after.nextStopIndex).toBe(before.nextStopIndex);
    expect(after.stopsVisited).toBe(before.stopsVisited);

    await page.getByTestId('basemap-night').click();
    await expect(map).toHaveAttribute('data-basemap', 'night');
    await expect(attribution(page)).not.toContainText(IMAGERY_ATTRIBUTION);
  });
});

test.describe('basemap persistence (US2)', () => {
  test('satellite is kept across view switches and reloads; a first visit starts on night', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MID_LEG);
    const map = await openAt(page, '3d');
    await page.getByTestId('basemap-satellite').click();
    await expect(map).toHaveAttribute('data-basemap', 'satellite');

    // FR-003: the same basemap in 2D and back in 3D.
    for (const view of ['2d', '3d'] as const) {
      await page.getByTestId(`view-${view}`).click();
      await expect(map).toHaveAttribute('data-view', view);
      await expect(map).toHaveAttribute('data-basemap', 'satellite');
    }

    // FR-008: restored on the next visit.
    await page.reload();
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'satellite');
    await expect(page.getByTestId('basemap-satellite')).toHaveAttribute('aria-pressed', 'true');

    // FR-007: a visitor with no saved choice gets the night map. Same (stubbed) context, so no
    // network: forget the saved preferences instead of opening a new browser context.
    await page.evaluate(() => {
      localStorage.clear();
    });
    await page.reload();
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'night');
  });
});

test.describe('imagery outage (US3)', () => {
  test('Santa stays on screen and one imagery notice explains the missing imagery', async ({
    page,
    setJourneyTime,
  }) => {
    // Registered on the page: takes precedence over the fixture's stub.
    await page.route(`${IMAGERY_ORIGIN}/**`, (route) => route.abort());
    await setJourneyTime(MID_LEG);
    const map = await openAt(page, '3d');
    await page.getByTestId('basemap-satellite').click();

    await expect(page.getByTestId('notice-imagery')).toBeVisible();
    await expect(page.getByTestId('notice-imagery')).toContainText('night map');
    await expect(page.locator('[data-testid="notice-imagery"]')).toHaveCount(1);
    // Not mistaken for a vector tile / glyph problem.
    await expect(page.getByTestId('notice-map')).toHaveCount(0);
    // The journey is still drawn and the panel still shown.
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    await expect(page.getByTestId('info-panel')).toBeVisible();
    expect(await page.evaluate(() => window.__SANTA_RENDERED__)).toBeDefined();
  });
});

// The switch stays one tap away (FR-002): notices and stop details leave it uncovered.
test.describe('basemap switch layout', () => {
  test('the imagery notice does not cover the switch at 768 px', async ({
    page,
    setJourneyTime,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.route(`${IMAGERY_ORIGIN}/**`, (route) => route.abort());
    await setJourneyTime(MID_LEG);
    await openAt(page, '2d');
    await page.getByTestId('basemap-satellite').click();
    const notice = await page.getByTestId('notice-imagery').boundingBox();
    const toggle = await page.getByRole('group', { name: 'Basemap' }).boundingBox();
    if (!notice || !toggle) throw new Error('notice or basemap switch missing');
    expect(overlaps(notice, toggle)).toBe(false);
    expect(await topmostAt(page, await boxOf(page, 'basemap-night'))).toBe('basemap-night');
  });

  test('on a short desktop window a notice leaves the info panel readable during a preview', async ({
    page,
    setJourneyTime,
  }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await page.route(`${IMAGERY_ORIGIN}/**`, (route) => route.abort());
    await setJourneyTime('2026-12-01T12:00:00.000Z');
    await openAt(page, '2d');
    await page.getByTestId('preview-start').click();
    await page.getByTestId('basemap-satellite').click();
    const notice = await boxOf(page, 'notice-imagery');
    const info = await boxOf(page, 'info-panel');
    expect(overlaps(notice, info)).toBe(false);
    expect(await topmostAt(page, await boxOf(page, 'basemap-night'))).toBe('basemap-night');
  });

  test.describe('360x740 phone', () => {
    test.use({ viewport: { width: 360, height: 740 } });
    test('stop details open below the switch', async ({ page, setJourneyTime }) => {
      await setJourneyTime(MID_LEG);
      await openAt(page, '2d');
      const point = await tappableStop(page, { width: 360, height: 740 });
      await page.mouse.click(point.x, point.y);
      const details = await page.getByTestId('stop-details').boundingBox();
      const toggle = await page.getByRole('group', { name: 'Basemap' }).boundingBox();
      if (!details || !toggle) throw new Error('stop details or basemap switch missing');
      expect(overlaps(details, toggle)).toBe(false);
      expect(await topmostAt(page, await boxOf(page, 'basemap-satellite'))).toBe(
        'basemap-satellite',
      );
    });
  });
});

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} missing`);
  return box;
}
