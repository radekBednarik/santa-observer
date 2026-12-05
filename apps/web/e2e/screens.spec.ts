import { expect, test } from './fixtures.ts';

// The error screen (route data unavailable) is centred and padded, with a way to retry.
test('the error screen is centred with a retry button', async ({ page }) => {
  await page.route(/\/data\/route\.[\w-]+\.json/, (route) => route.abort());
  await page.goto('./');
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  const screen = page.locator('main.screen');
  await expect(screen).toHaveCSS('display', 'grid');
  await expect(screen).toHaveCSS('text-align', 'center');

  const viewport = page.viewportSize();
  const box = await page.getByRole('heading', { level: 1 }).boundingBox();
  if (!viewport || !box) throw new Error('no heading');
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
