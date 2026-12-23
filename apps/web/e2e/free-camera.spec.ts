// Free camera on the globe (specs/005): orbit while following, keep the chosen angle, keys,
// touch, compass and the "Behind Santa" chase view.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

interface Camera {
  bearing: number;
  pitch: number;
  center: [number, number];
  santa: readonly [number, number];
  heading: number;
}

async function camera(page: Page): Promise<Camera> {
  return page.evaluate(() => ({
    bearing: window.__SANTA_MAP_BEARING__ ?? Number.NaN,
    pitch: window.__SANTA_MAP_PITCH__ ?? Number.NaN,
    center: window.__SANTA_MAP_CENTER__ ?? [Number.NaN, Number.NaN],
    santa: window.__SANTA_RENDERED__ ?? [Number.NaN, Number.NaN],
    heading: window.__SANTA_HEADING__ ?? Number.NaN,
  }));
}

/** Shortest angle between two bearings, in degrees. */
function angleBetween(a: number, b: number): number {
  return Math.abs(((((b - a + 180) % 360) + 360) % 360) - 180);
}

function expectCentredOnSanta(cam: Camera) {
  expect(Math.abs(cam.center[0] - cam.santa[0])).toBeLessThan(0.05);
  expect(Math.abs(cam.center[1] - cam.santa[1])).toBeLessThan(0.05);
}

/**
 * The globe with a paused page clock: frame callbacks run only when the test advances it, which
 * keeps software WebGL on small CI runners responsive to input (see follow.spec.ts).
 */
async function openGlobe(page: Page, setJourneyTime: (iso: string) => Promise<void>) {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setJourneyTime('2026-12-24T22:27:30.000Z');
  await page.goto('./');
  await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2000);
  await page.getByTestId('view-3d').click();
  await page.clock.runFor(200);
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-view', '3d');
  const box = await map.boundingBox();
  if (!box) throw new Error('map not laid out');
  return { cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
}

async function mouseDrag(
  page: Page,
  from: { cx: number; cy: number },
  dx: number,
  dy: number,
  button: 'left' | 'right' = 'left',
) {
  await page.mouse.move(from.cx, from.cy);
  await page.mouse.down({ button });
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(from.cx + (dx * i) / 10, from.cy + (dy * i) / 10);
    await page.clock.runFor(20);
  }
  await page.mouse.up({ button });
  await page.clock.runFor(100);
}

test.describe('while following Santa on the globe (US1)', () => {
  test('a drag orbits around Santa, who stays centred, and the angle is kept', async ({
    page,
    setJourneyTime,
  }) => {
    const centre = await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    const start = await camera(page);
    expect(start.pitch).toBeCloseTo(50, 0);

    // Sideways: the compass direction changes (FR-003).
    await mouseDrag(page, centre, 100, 0);
    const turned = await camera(page);
    expect(angleBetween(start.bearing, turned.bearing)).toBeGreaterThan(20);
    // Down: the tilt goes towards flat.
    await mouseDrag(page, centre, 0, 40);
    const tilted = await camera(page);
    expect(tilted.pitch).toBeLessThan(start.pitch - 10);
    expect(tilted.pitch).toBeGreaterThanOrEqual(0);
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    expectCentredOnSanta(tilted);

    // Santa keeps flying: the chosen angle stays (FR-006, SC-002).
    await page.clock.runFor(2000);
    const later = await camera(page);
    expect(angleBetween(later.bearing, tilted.bearing)).toBeLessThan(1);
    expect(Math.abs(later.pitch - tilted.pitch)).toBeLessThan(1);
    expectCentredOnSanta(later);
  });

  test('the tilt never goes past 60° (FR-002)', async ({ page, setJourneyTime }) => {
    const centre = await openGlobe(page, setJourneyTime);
    await mouseDrag(page, centre, 0, -200);
    expect((await camera(page)).pitch).toBeLessThanOrEqual(60);
    expect((await camera(page)).pitch).toBeGreaterThan(55);
  });

  test('arrow keys orbit and keep following (FR-005)', async ({ page, setJourneyTime }) => {
    await openGlobe(page, setJourneyTime);
    const before = await camera(page);
    await page.locator('.maplibregl-canvas').focus();
    await page.keyboard.press('ArrowRight');
    await page.clock.runFor(50);
    const after = await camera(page);
    expect(angleBetween(before.bearing, after.bearing)).toBeCloseTo(15, 0);
    await page.keyboard.press('ArrowDown');
    await page.clock.runFor(50);
    expect((await camera(page)).pitch).toBeCloseTo(before.pitch - 10, 0);
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
    expectCentredOnSanta(await camera(page));
  });

  test('a one-finger touch drag orbits (SC-004)', async ({ page, setJourneyTime }) => {
    const { cx, cy } = await openGlobe(page, setJourneyTime);
    const before = await camera(page);
    await page.evaluate(
      ({ cx, cy }) => {
        const target = document.querySelector('.maplibregl-canvas-container');
        if (!target) throw new Error('no canvas container');
        const fire = (type: string, x: number) =>
          target.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 42,
              pointerType: 'touch',
              isPrimary: true,
              clientX: x,
              clientY: cy,
              bubbles: true,
              cancelable: true,
            }),
          );
        fire('pointerdown', cx);
        for (let i = 1; i <= 10; i++) fire('pointermove', cx + i * 8);
        fire('pointerup', cx + 80);
      },
      { cx, cy },
    );
    await page.clock.runFor(100);
    const after = await camera(page);
    expect(angleBetween(before.bearing, after.bearing)).toBeGreaterThan(20);
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('turning and tilting freely, and the compass (US2)', () => {
  test('Shift + arrows turn while following, without being cut short', async ({
    page,
    setJourneyTime,
  }) => {
    await openGlobe(page, setJourneyTime);
    const before = await camera(page);
    await page.locator('.maplibregl-canvas').focus();
    await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 10; i++) await page.clock.runFor(50);
    const after = await camera(page);
    expect(angleBetween(before.bearing, after.bearing)).toBeGreaterThan(10);
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
  });

  test('without following: right-drag turns and tilts, left drag pans, compass resets', async ({
    page,
    setJourneyTime,
  }) => {
    const centre = await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    await page.clock.runFor(100);
    const compass = page.getByTestId('compass-button');
    await expect(compass).toBeVisible();
    await expect(compass).toHaveAccessibleName('Reset view to north');

    const flat = await camera(page);
    await mouseDrag(page, centre, 80, -60, 'right');
    const turned = await camera(page);
    expect(angleBetween(flat.bearing, turned.bearing)).toBeGreaterThan(5);
    expect(turned.pitch).toBeGreaterThan(flat.pitch + 5);
    await expect(follow).toHaveAttribute('aria-pressed', 'false');

    // A plain drag pans as before (FR-007).
    await mouseDrag(page, centre, 100, 0);
    const panned = await camera(page);
    expect(angleBetween(turned.bearing, panned.bearing)).toBeLessThan(1);
    expect(Math.abs(panned.center[0] - turned.center[0])).toBeGreaterThan(1);

    // Reduced motion: low quality, the reset is instant (SC-005).
    await compass.click();
    await page.clock.runFor(100);
    const reset = await camera(page);
    expect(angleBetween(reset.bearing, 0)).toBeLessThan(1);
    expect(reset.pitch).toBeLessThan(1);
  });

  test('while following, the compass returns to north-up and the follow tilt', async ({
    page,
    setJourneyTime,
  }) => {
    const centre = await openGlobe(page, setJourneyTime);
    await mouseDrag(page, centre, 120, 40);
    expect(angleBetween((await camera(page)).bearing, 0)).toBeGreaterThan(20);
    await page.getByTestId('compass-button').click();
    for (let i = 0; i < 40; i++) await page.clock.runFor(100);
    const reset = await camera(page);
    expect(angleBetween(reset.bearing, 0)).toBeLessThan(1);
    expect(Math.abs(reset.pitch - 50)).toBeLessThan(1);
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the compass and Behind Santa are only on the globe', async ({ page, setJourneyTime }) => {
    await openGlobe(page, setJourneyTime);
    await expect(page.getByTestId('compass-button')).toBeVisible();
    await expect(page.getByTestId('chase-button')).toBeVisible();
    await page.getByTestId('view-2d').click();
    await page.clock.runFor(200);
    await expect(page.getByTestId('map')).toHaveAttribute('data-view', '2d');
    await expect(page.getByTestId('compass-button')).toHaveCount(0);
    await expect(page.getByTestId('chase-button')).toHaveCount(0);
    expect(angleBetween((await camera(page)).bearing, 0)).toBeLessThan(0.5);
  });
});

test.describe('"Behind Santa" chase view (US3)', () => {
  async function settle(page: Page) {
    // One frame per 100 ms: `runFor` would draw six.
    for (let i = 0; i < 25; i++) await page.clock.fastForward(100);
  }

  test('turns following on and turns the view with Santa', async ({ page, setJourneyTime }) => {
    await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    const chase = page.getByTestId('chase-button');
    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    await chase.click();
    await expect(chase).toHaveAttribute('aria-pressed', 'true');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    await settle(page);
    const cam = await camera(page);
    expect(angleBetween(cam.bearing, cam.heading)).toBeLessThan(5);
    expectCentredOnSanta(cam);
  });

  test('tilting keeps it; a sideways drag ends it but not following', async ({
    page,
    setJourneyTime,
  }) => {
    const centre = await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    const chase = page.getByTestId('chase-button');
    await chase.click();
    await settle(page);
    await mouseDrag(page, centre, 2, 40);
    await expect(chase).toHaveAttribute('aria-pressed', 'true');
    await mouseDrag(page, centre, 120, 0);
    await expect(chase).toHaveAttribute('aria-pressed', 'false');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    const chosen = await camera(page);
    await settle(page);
    expect(angleBetween((await camera(page)).bearing, chosen.bearing)).toBeLessThan(1);
  });

  test('a right-drag turn or the compass ends it, following stays on (FR-011)', async ({
    page,
    setJourneyTime,
  }) => {
    const centre = await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    const chase = page.getByTestId('chase-button');
    await chase.click();
    await settle(page);
    await mouseDrag(page, centre, 120, 0, 'right');
    await expect(chase).toHaveAttribute('aria-pressed', 'false');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');

    await chase.click();
    await settle(page);
    await page.getByTestId('compass-button').click();
    await expect(chase).toHaveAttribute('aria-pressed', 'false');
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    await settle(page);
    await settle(page);
    expect(angleBetween((await camera(page)).bearing, 0)).toBeLessThan(1);
  });

  test('ends with Follow Santa, resumes after 2D, and is remembered', async ({
    page,
    setJourneyTime,
  }) => {
    await openGlobe(page, setJourneyTime);
    const follow = page.getByTestId('follow-button');
    const chase = page.getByTestId('chase-button');
    await chase.click();
    await follow.click();
    await expect(chase).toHaveAttribute('aria-pressed', 'false');

    await chase.click();
    await page.getByTestId('view-2d').click();
    await page.clock.runFor(200);
    await page.getByTestId('view-3d').click();
    await page.clock.runFor(200);
    await expect(chase).toHaveAttribute('aria-pressed', 'true');
    await settle(page);
    const cam = await camera(page);
    expect(angleBetween(cam.bearing, cam.heading)).toBeLessThan(5);

    // The paused page clock survives a reload: let time flow again first.
    await page.clock.resume();
    await page.reload();
    await expect(page.locator('[data-journey-ready="true"]')).toBeVisible();
    await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
    await expect(page.getByTestId('chase-button')).toHaveAttribute('aria-pressed', 'true');
  });
});
