import { animationFrames, expect, test } from './fixtures.ts';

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
    await animationFrames(page); // each move in its own frame
  }
  await page.mouse.up();
  await expect(button).toHaveAttribute('aria-pressed', 'false');

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

async function readyWithFollowOn(
  page: import('@playwright/test').Page,
  setJourneyTime: (iso: string) => Promise<void>,
) {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('/');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  const button = page.getByTestId('follow-button');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  return button;
}

test('a single mouse-wheel notch stops following', async ({ page, setJourneyTime }) => {
  const button = await readyWithFollowOn(page, setJourneyTime);
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('map not laid out');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 120);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('keyboard panning stops following', async ({ page, setJourneyTime }) => {
  const button = await readyWithFollowOn(page, setJourneyTime);
  await page.locator('.maplibregl-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

// US2 scenario 3: on the globe, Follow Santa keeps working and globe drag/zoom turn it off.
test('on the 3D globe, dragging and zooming stop following', async ({ page, setJourneyTime }) => {
  const button = await readyWithFollowOn(page, setJourneyTime);
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('map not laid out');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(cx + i * 15, cy + i * 5);
    await animationFrames(page); // each move in its own frame
  }
  await page.mouse.up();
  await expect(button).toHaveAttribute('aria-pressed', 'false');

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -120);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
