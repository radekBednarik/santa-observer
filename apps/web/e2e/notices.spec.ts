import { expect, test } from './fixtures.ts';

// Edge case: tiles fail to load. Santa, path and panel stay; a non-blocking notice appears.
test('shows a map notice when tiles cannot be loaded', async ({ page, setJourneyTime }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await expect(page.getByTestId('notice-map')).toBeVisible();
  await expect(page.getByTestId('info-panel')).toBeVisible();
});

// FR-006 fallback: no server time. The device clock is used and the visitor is told.
test('shows a "time not verified" notice when /api/time fails', async ({ page }) => {
  await page.route('**/api/time', (route) => route.fulfill({ status: 503, body: '' }));
  await page.clock.install({ time: Date.parse('2026-12-24T22:27:30.000Z') });
  await page.goto('./');
  await expect(page.getByTestId('notice-time')).toBeVisible();
  await expect(page.getByTestId('info-panel')).toBeVisible();
  expect(await page.evaluate(() => window.__SANTA_STATE__?.trusted)).toBe(false);
});

// Notices must not cover the follow button on tablet-width layouts.
test('notices leave the follow and landmark buttons clickable at 768 px', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await page.route('**/api/time', (route) => route.fulfill({ status: 503, body: '' }));
  await page.clock.install({ time: Date.parse('2026-12-24T22:27:30.000Z') });
  await page.goto('./');
  await expect(page.getByTestId('notice-map')).toBeVisible();
  await expect(page.getByTestId('notice-time')).toBeVisible();
  // The round switches stand in a column here; the top one is on the globe only (specs/022).
  await page.getByTestId('view-3d').click();
  for (const id of [
    'follow-button',
    'auto-landmarks-button',
    'snow-button',
    'music-button',
    'sound-button',
  ]) {
    const button = await page.getByTestId(id).boundingBox();
    if (!button) throw new Error(`no ${id}`);
    const topmost = await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'),
      { x: button.x + button.width / 2, y: button.y + button.height / 2 },
    );
    expect(topmost).toBe(id);
  }
});

// A hanging (not failing) tile server must not keep Santa off the map: layers attach once the
// style is parsed, without waiting for basemap tiles.
test('shows Santa even when the tile server never answers', async ({ page, setJourneyTime }) => {
  await page.route('https://tiles.openfreemap.org/**', () => {
    // Never fulfil: the request hangs.
  });
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '2d');
  await expect(page.getByTestId('info-panel')).toBeVisible();
});
