import type { Page } from '@playwright/test';
import { expect, readSantaState, test } from './fixtures.ts';

// specs/003-santa-3d-sleigh: the 3D sleigh team on the globe (contracts/ui-and-assets.md).
// Mid-leg towards Khartoum (arrival 22:30:30Z), as in the other specs.
const MID_LEG = '2026-12-24T22:27:30.000Z';
/** Just after arriving in Khartoum (20 s dwell from 22:30:30Z): Santa is on the stop. */
const AT_KHARTOUM = '2026-12-24T22:30:31.000Z';

type ModelInfo = NonNullable<Window['__SANTA_MODEL__']>;
const modelInfo = (page: Page) => page.evaluate(() => window.__SANTA_MODEL__);

async function open3d(page: Page, setJourneyTime: (iso: string) => Promise<void>, iso = MID_LEG) {
  await setJourneyTime(iso);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-view', '3d');
  return map;
}

const headingGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

test.describe('3D sleigh team', () => {
  // Software WebGL in headless browsers: a smaller view keeps the globe responsive.
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('replaces the flat sleigh in 3D at Santa, facing his heading (US1, SC-001)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open3d(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await expect(map).toHaveAttribute('data-santa-icon', 'hidden');

    // Freeze time and let a few frames draw, so the model and the shared state are read for the
    // same instant (in one evaluate).
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.clock.runFor(500);
    const [model, state] = (await page.evaluate(() => [
      window.__SANTA_MODEL__,
      window.__SANTA_STATE__,
    ])) as [ModelInfo, NonNullable<Window['__SANTA_STATE__']>];
    expect(Math.abs(model.lat - state.position.lat)).toBeLessThan(0.01);
    expect(Math.abs(model.lng - state.position.lon)).toBeLessThan(0.01);
    expect(headingGap(model.headingDeg, state.headingDeg)).toBeLessThan(10);
    expect(model.sizePx).toBeGreaterThanOrEqual(48);

    // Back to 2D: the flat picture, no model (FR-005).
    await page.clock.resume();
    await page.getByTestId('view-2d').click();
    await expect(map).toHaveAttribute('data-view', '2d');
    await expect(map).toHaveAttribute('data-santa-icon', 'visible');
    await expect(map).not.toHaveAttribute('data-santa-model-shown', 'true');
  });

  test('is never downloaded in 2D, and is served under the base path (FR-011, FR-013)', async ({
    page,
    setJourneyTime,
    baseURL,
  }) => {
    const modelRequests: string[] = [];
    page.on('request', (request) => {
      if (/\.glb(\?|$)|\.js(\?|$)/.test(request.url())) modelRequests.push(request.url());
    });
    await setJourneyTime(MID_LEG);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    // Everything the 2D page needs is loaded by now; nothing else may follow (no model files, no
    // three.js chunk, whatever name the bundler gives it).
    modelRequests.length = 0;
    await page.clock.runFor(2000);
    expect(modelRequests).toEqual([]);
    await expect(map).toHaveAttribute('data-santa-model', 'idle');

    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    // Only the reindeer: the sleigh and Santa are built by the app (specs/011 FR-016).
    expect(modelRequests.filter((url) => url.endsWith('.glb'))).toHaveLength(1);
    expect(modelRequests.some((url) => url.endsWith('.js'))).toBe(true); // the lazy chunk
    for (const url of modelRequests) expect(url.startsWith(baseURL ?? '')).toBe(true);
  });

  test('grows when the visitor zooms in (FR-004)', async ({ page, setJourneyTime }) => {
    const map = await open3d(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    // Look at the whole globe first: turn following (and its close-up) off, then zoom out.
    await page.getByTestId('follow-button').click();
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'false');
    const box = await map.boundingBox();
    if (!box) throw new Error('map not laid out');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // Wheel until it holds: a slow frame merges several steps into one.
    const size = async () => (await modelInfo(page))?.sizePx ?? Number.NaN;
    const wheelUntil = (deltaY: number, done: (px: number) => boolean) =>
      expect(async () => {
        if (done(await size())) return;
        await page.mouse.wheel(0, deltaY);
        throw new Error(`still ${String(await size())} px`);
      }).toPass({ intervals: [250], timeout: 30_000 });
    await wheelUntil(400, (px) => px < 60);
    const before = await size();
    await wheelUntil(-400, (px) => px > before + 20);
  });

  test('does not catch clicks meant for a stop (FR-017)', async ({ page, setJourneyTime }) => {
    await setJourneyTime(AT_KHARTOUM);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    // Hold time at the start of the stop; frames run only when the test advances the clock.
    // 1 s ahead: under a loaded suite the running clock can pass a closer target before
    // pauseAt runs ("Cannot fast-forward to the past"); the stop lasts 20 s.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.getByTestId('view-3d').click();
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return map.getAttribute('data-santa-model-shown');
      })
      .toBe('true');
    // Following keeps Santa, and so the stop, at the map centre, right under the model.
    expect((await readSantaState(page)).phase).toBe('at-stop');
    const box = await map.boundingBox();
    if (!box) throw new Error('map not laid out');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.clock.runFor(200);
    await expect(page.getByTestId('stop-details')).toContainText('Khartoum');
  });

  // specs/005: on the globe only the button stops following; a drag without following pans.
  test('following tilts the globe; a pan keeps the tilt; 2D is flat (US2)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await open3d(page, setJourneyTime);
    const pitch = () => page.evaluate(() => window.__SANTA_MAP_PITCH__);
    const follow = page.getByTestId('follow-button');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(pitch).toBeCloseTo(50, 0);

    const box = await map.boundingBox();
    if (!box) throw new Error('map not laid out');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(cx + i * 15, cy + i * 5);
      await page.clock.runFor(20);
    }
    await page.mouse.up();
    await page.clock.runFor(500);
    expect(await pitch()).toBeCloseTo(50, 0);

    await page.getByTestId('view-2d').click();
    await expect(map).toHaveAttribute('data-view', '2d');
    await expect.poll(pitch).toBe(0);
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    await page.clock.runFor(500);
    expect(await pitch()).toBe(0);
  });

  test('gallops in full quality (US3, FR-009)', async ({ page, setJourneyTime }) => {
    const map = await open3d(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-model-animated', 'true');
    const first = (await modelInfo(page))?.pose ?? 0;
    await page.clock.runFor(500);
    await expect.poll(async () => (await modelInfo(page))?.pose).not.toBe(first);
  });

  test('holds still under reduced motion, nose still lit (US3, FR-010)', async ({
    page,
    setJourneyTime,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const map = await open3d(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-quality', 'low');
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    await expect(map).toHaveAttribute('data-model-animated', 'false');
    expect((await modelInfo(page))?.pose).toBe(0);
    await page.clock.runFor(500);
    expect((await modelInfo(page))?.pose).toBe(0);
  });

  test('falls back to the flat sleigh when the model cannot load (US3, FR-011, FR-012)', async ({
    page,
    setJourneyTime,
  }) => {
    await page.route('**/*.glb', (route) => route.abort());
    const map = await open3d(page, setJourneyTime);
    await expect(map).toHaveAttribute('data-santa-model', 'failed');
    await expect(map).toHaveAttribute('data-santa-icon', 'visible');
    await expect(map).not.toHaveAttribute('data-santa-model-shown', 'true');
    // Santa is still drawn (flat) and the app carries on, with no notice about the model.
    const rendered = await page.evaluate(() => window.__SANTA_RENDERED__);
    const state = await readSantaState(page);
    expect(Math.abs((rendered?.[1] ?? 0) - state.position.lat)).toBeLessThan(0.5);
    await expect(page.locator('.notice')).toHaveCount(0);
  });

  test.describe('measured', () => {
    // As a visitor sees it: every pixel, and slow frames count.
    test.use({ judgeFrames: true, deviceScaleFactor: 1 });

    // SC-003 depends on the machine (software WebGL in CI), so it is enforced only in an opt-in
    // performance run, like the view-switch timing (Constitution III: deterministic gate).
    test('keeps full quality with the animated model (SC-003, opt-in E2E_PERF=1)', async ({
      page,
      setJourneyTime,
    }) => {
      test.skip(process.env.E2E_PERF !== '1', 'performance run only');
      const map = await open3d(page, setJourneyTime);
      await expect(map).toHaveAttribute('data-model-animated', 'true');
      // Warm-up window plus one measuring window of the quality monitor (5 s each), in real time.
      await page.waitForTimeout(11_000);
      await expect(map).toHaveAttribute('data-quality', 'high');
    });
  });
});
