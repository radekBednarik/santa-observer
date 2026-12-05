import { expect, test } from './fixtures.ts';

// FR-012: Follow Santa is on by default, a user drag turns it off, the button turns it back on.
test('a user drag stops following Santa and the button resumes it', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('/');
  await santaState();
  // The follow controller exists once the journey layers are attached.
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  const button = page.getByTestId('follow-button');
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  const map = page.getByTestId('map');
  const box = await map.boundingBox();
  if (!box) throw new Error('map not laid out');
  // Drag like a person: MapLibre recognises drags across animation frames, so moves sent all
  // within one frame (Playwright's `steps`) are not seen as a drag.
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(cx + i * 20, cy + i * 8);
    await page.waitForTimeout(30);
  }
  await page.mouse.up();
  await expect(button).toHaveAttribute('aria-pressed', 'false');

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});
