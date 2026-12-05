import { expect, test } from './fixtures.ts';

// Edge case: tiles fail to load. Santa, path and panel stay; a non-blocking notice appears.
test('shows a map notice when tiles cannot be loaded', async ({ page, setJourneyTime }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('/');
  await expect(page.getByTestId('notice-map')).toBeVisible();
  await expect(page.getByTestId('info-panel')).toBeVisible();
});

// FR-006 fallback: no server time. The device clock is used and the visitor is told.
test('shows a "time not verified" notice when /api/time fails', async ({ page }) => {
  await page.route('**/api/time', (route) => route.fulfill({ status: 503, body: '' }));
  await page.clock.install({ time: Date.parse('2026-12-24T22:27:30.000Z') });
  await page.goto('/');
  await expect(page.getByTestId('notice-time')).toBeVisible();
  await expect(page.getByTestId('info-panel')).toBeVisible();
  expect(await page.evaluate(() => window.__SANTA_STATE__?.trusted)).toBe(false);
});
