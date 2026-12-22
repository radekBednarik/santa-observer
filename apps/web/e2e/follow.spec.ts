import { expect, test } from './fixtures.ts';

// FR-012: Follow Santa is on by default, a user drag turns it off, the button turns it back on.
test('a user drag stops following Santa and the button resumes it', async ({
  page,
  setJourneyTime,
  santaState,
}) => {
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await santaState();
  // The follow controller exists once the journey layers are attached.
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  const button = page.getByTestId('follow-button');
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  const map = page.getByTestId('map');
  const box = await map.boundingBox();
  if (!box) throw new Error('map not laid out');
  // Drag like a person, one move at a time. The page's (fake) clock is advanced between moves so
  // frame callbacks run deterministically (each round trip usually spans a frame anyway).
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(cx + i * 20, cy + i * 8);
    await page.clock.runFor(20);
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
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  const button = page.getByTestId('follow-button');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  return button;
}

// specs/026 FR-005.
test('zooming the 2D map with the wheel or a key keeps following', async ({
  page,
  setJourneyTime,
}) => {
  const button = await readyWithFollowOn(page, setJourneyTime);
  const box = await page.getByTestId('map').boundingBox();
  if (!box) throw new Error('map not laid out');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const zoom = () => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 0);
  await expect.poll(zoom).toBeGreaterThan(0);
  const start = await zoom();
  await page.mouse.wheel(0, -120);
  await expect.poll(zoom).toBeGreaterThan(start + 0.05);
  // MapLibre ignores keys until the wheel's zoom has ended.
  await page.waitForTimeout(600);
  await page.locator('.maplibregl-canvas').focus();
  const wheeled = await zoom();
  await page.keyboard.press('+');
  // The whole step: following does not cut the key's animation short.
  await expect.poll(zoom).toBeGreaterThan(wheeled + 0.95);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('keyboard panning stops following', async ({ page, setJourneyTime }) => {
  const button = await readyWithFollowOn(page, setJourneyTime);
  await page.locator('.maplibregl-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

// specs/026 US3: with reduced motion MapLibre draws the whole pan at once, before it reports it.
test('keyboard panning stops following and moves the map with reduced motion', async ({
  page,
  setJourneyTime,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const button = await readyWithFollowOn(page, setJourneyTime);
  const lon = () => page.evaluate(() => window.__SANTA_MAP_CENTER__?.[0]);
  await expect.poll(lon).toBeDefined();
  const start = (await lon()) ?? 0;
  await page.locator('.maplibregl-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  // 100 px east at zoom 1.4 is about 27 degrees.
  await expect
    .poll(async () => (((((await lon()) ?? 0) - start) % 360) + 360) % 360)
    .toBeGreaterThan(10);
});

// specs/005 FR-003, FR-004: on the globe the visitor steers the camera while following; a drag
// orbits around Santa and zooming keeps following.
test('on the 3D globe, dragging orbits and zooming keeps following', async ({
  page,
  setJourneyTime,
}) => {
  // The globe is rendered in software in headless browsers, which is slow on small CI runners:
  // render a smaller view in the app's light mode, and pause the page clock so frame callbacks
  // run only when the test advances it, leaving the main thread free to handle input.
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const button = await readyWithFollowOn(page, setJourneyTime);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2000);
  await page.getByTestId('view-3d').click();
  await page.clock.runFor(200);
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
    await page.clock.runFor(20);
  }
  await page.mouse.up();
  await page.clock.runFor(100);
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -120);
  await page.clock.runFor(100);
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  // The button is still the way to stop following.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
