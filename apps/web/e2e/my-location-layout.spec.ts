import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// My location on small screens: the panel fits the screen and every control can be used, on the
// map and in the no-WebGL status view (FR-019, FR-026 to FR-029, constitution Principle II).
async function chooseAndClear(page: Page, viewport: { width: number; height: number }) {
  await page.getByTestId('my-location-open').click();
  const panel = page.getByTestId('my-location');
  await page.getByTestId('area-search').fill('a');
  await expect(page.getByRole('option').first()).toBeVisible();
  const box = await panel.boundingBox();
  if (!box) throw new Error('no panel');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);

  await page.getByTestId('area-search').fill('Prag');
  await page.getByRole('option', { name: /Prague, Czechia/ }).click();
  await expect(page.getByTestId('area-eta')).toBeVisible();
  // Playwright clicks only an element it can scroll into view and that receives the click.
  await panel.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByTestId('area-status')).toHaveCount(0);
}

/** FR-021: the About dialog opens at the top, fits the screen and returns focus on Escape. */
async function checkAbout(page: Page, viewport: { width: number; height: number }) {
  await page.getByTestId('about-open').click();
  const dialog = page.getByTestId('about');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('CC BY 4.0');
  await expect(page.getByRole('heading', { name: 'About Santa Observer' })).toBeFocused();
  const box = await dialog.boundingBox();
  if (!box) throw new Error('no dialog');
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  expect(box.x + box.width).toBeLessThan(viewport.width);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('about-open')).toBeFocused();
}

for (const viewport of [
  { width: 360, height: 740 },
  { width: 740, height: 360 },
]) {
  test(`My location fits and works on a ${String(viewport.width)}x${String(viewport.height)} phone`, async ({
    page,
    setJourneyTime,
  }) => {
    await page.setViewportSize(viewport);
    await setJourneyTime('2026-12-24T22:27:30.000Z');
    await page.goto('./');
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    await chooseAndClear(page, viewport);
    await checkAbout(page, viewport);
  });
}

test('My location works in the status view on a 740x360 phone', async ({
  page,
  setJourneyTime,
}) => {
  const viewport = { width: 740, height: 360 };
  await page.setViewportSize(viewport);
  await page.addInitScript(() => {
    // No WebGL2: the app shows the text status view instead of a map.
    const proto = HTMLCanvasElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, 'getContext')?.value as (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) => unknown;
    Object.defineProperty(proto, 'getContext', {
      configurable: true,
      value(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type === 'webgl2' ? null : original.call(this, type, ...rest);
      },
    });
  });
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await expect(page.locator('.status-view')).toBeVisible();
  await chooseAndClear(page, viewport);
  await checkAbout(page, viewport);
});
