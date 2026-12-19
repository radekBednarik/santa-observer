import type { Page } from '@playwright/test';
import { siderealAngleDeg } from '@santa/core';
import { expect, test } from './fixtures.ts';

// specs/023-starry-sky (contracts/sky-debug.md, quickstart.md). Tiles are stubbed, so the space
// around the globe is the flat sky colour plus the stars and the Milky Way. On Christmas Eve at
// 20:00 UTC, with the camera left where it followed Santa and zoomed far out, Altair is in open
// space; in the follow view it is behind Earth.
const EVENING = '2026-12-24T20:00:00.000Z';
const VIEWPORT = { width: 1280, height: 800 };

type Rgb = [number, number, number];
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * For each point, the brightest pixel within 2 px and the mean of a ring 8 to 10 px away, from a
 * screenshot decoded in the page (no image dependency).
 */
async function spots(page: Page, points: { x: number; y: number }[]) {
  const shot = await page.screenshot();
  return page.evaluate(
    async ({ data, at }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no 2D context');
      context.drawImage(image, 0, 0);
      const rgb = (x: number, y: number): [number, number, number] => {
        const p = context.getImageData(x, y, 1, 1).data;
        return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0];
      };
      const lum = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
      return at.map(({ x, y }) => {
        const cx = Math.round(x);
        const cy = Math.round(y);
        let peak: [number, number, number] = [0, 0, 0];
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const c = rgb(cx + dx, cy + dy);
            if (lum(c) > lum(peak)) peak = c;
          }
        }
        let ring = 0;
        const ringRgb: [number, number, number] = [0, 0, 0];
        let n = 0;
        for (let a = 0; a < 16; a++) {
          const angle = (a / 16) * 2 * Math.PI;
          for (const r of [8, 10]) {
            const c = rgb(
              Math.round(cx + r * Math.cos(angle)),
              Math.round(cy + r * Math.sin(angle)),
            );
            ring += lum(c);
            ringRgb[0] += c[0];
            ringRgb[1] += c[1];
            ringRgb[2] += c[2];
            n++;
          }
        }
        return {
          peak,
          ring: ring / n,
          ringRgb: [ringRgb[0] / n, ringRgb[1] / n, ringRgb[2] / n] as [number, number, number],
        };
      });
    },
    { data: shot.toString('base64'), at: points },
  );
}

const sky = (page: Page) =>
  page.evaluate(() => {
    const debug = window.__SANTA_SKY__;
    if (!debug) return null;
    return {
      drawn: debug.drawn,
      stars: debug.stars,
      plan: debug.plan,
      milkyWayReady: debug.milkyWayReady,
      siderealDeg: debug.siderealDeg,
    };
  });

const locate = (page: Page, name: string) =>
  page.evaluate((star) => window.__SANTA_SKY__?.locate(star) ?? null, name);

/** The globe, no longer following, zoomed out until it is small in a sky full of stars. */
async function openSky(page: Page, setJourneyTime: (iso: string) => Promise<void>, iso: string) {
  test.slow();
  await setJourneyTime(iso);
  await page.setViewportSize(VIEWPORT);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await page.getByTestId('view-3d').click();
  await expect(map).toHaveAttribute('data-view', '3d');
  await page.getByTestId('follow-button').click();
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
  for (let i = 0; i < 15; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(100);
  }
  await expect.poll(() => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 99)).toBeLessThan(0);
  // Wait until the wheel's zoom animation has ended: the camera must be still when sampled.
  const camera = () =>
    page.evaluate(() => JSON.stringify([window.__SANTA_MAP_ZOOM__, window.__SANTA_MAP_CENTER__]));
  let before = await camera();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(400);
    const after = await camera();
    if (after === before) break;
    before = after;
  }
  await expect.poll(async () => (await sky(page))?.drawn).toBe(true);
  return map;
}

test.describe('starry sky around the globe', () => {
  test('draws the real stars in the space around Earth, under everything else (US1)', async ({
    page,
    setJourneyTime,
  }) => {
    // Reduced motion: no twinkle, so a star's brightness is its catalogue brightness.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const map = await openSky(page, setJourneyTime, EVENING);
    const state = await sky(page);
    expect(state?.stars).toBeGreaterThan(4_000);
    // The globe camera sees about a twentieth of the sky (SC-001).
    expect(await page.evaluate(() => window.__SANTA_SKY__?.countVisible() ?? 0)).toBeGreaterThan(
      150,
    );
    // Under Earth, its layers and the gift-bringer (FR-014).
    expect((await map.getAttribute('data-layer-order'))?.split(',')[0]).toBe('sky');

    const altair = await locate(page, 'Altair');
    expect(altair?.visibility).toBe(1);
    if (!altair) throw new Error('Altair not located');
    expect(altair.x).toBeGreaterThan(0);
    expect(altair.x).toBeLessThan(VIEWPORT.width);
    const [spot] = await spots(page, [altair]);
    if (!spot) throw new Error('no pixels');
    // A bright point exactly where the catalogue puts it, on a dark sky.
    expect(luminance(spot.peak)).toBeGreaterThan(spot.ring + 60);
  });

  test('hides stars behind Earth (US1)', async ({ page, setJourneyTime }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setJourneyTime(EVENING);
    await page.setViewportSize(VIEWPORT);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    // Following: Earth fills the lower part of the view, Altair is behind it.
    await expect.poll(async () => (await sky(page))?.drawn).toBe(true);
    await expect
      .poll(async () => (await locate(page, 'Altair'))?.visibility ?? -1, { timeout: 20_000 })
      .toBe(0);
    const altair = await locate(page, 'Altair');
    if (!altair) throw new Error('Altair not located');
    expect(altair.y).toBeGreaterThan(VIEWPORT.height / 2);
    const [spot] = await spots(page, [altair]);
    if (!spot) throw new Error('no pixels');
    // No star-bright point there: the night side of the globe.
    expect(luminance(spot.peak)).toBeLessThan(spot.ring + 40);
  });

  // Six hours apart: the sky has turned by 90.25° relative to Earth (SC-003, with the unit tests).
  for (const [iso, star] of [
    ['2026-12-24T14:00:00.000Z', 'Polaris'],
    [EVENING, 'Altair'],
  ] as const) {
    test(`turns the sky to the sidereal time of the shown moment: ${star} at ${iso} (US2)`, async ({
      page,
      setJourneyTime,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openSky(page, setJourneyTime, iso);
      const shown = (await sky(page))?.siderealDeg ?? Number.NaN;
      // The displayed instant has moved on by a few seconds of loading at most (0.004°/s).
      expect(Math.abs(shown - siderealAngleDeg(Date.parse(iso)))).toBeLessThan(0.5);
      // The GPU turned the sky the same way: the star the hook places on screen is drawn there.
      const at = await locate(page, star);
      if (!at) throw new Error(`${star} not located`);
      expect(at.visibility).toBe(1);
      const [spot] = await spots(page, [at]);
      if (!spot) throw new Error('no pixels');
      expect(luminance(spot.peak)).toBeGreaterThan(spot.ring + 40);
    });
  }

  // A star's own light (its brightest pixel minus the sky around it) keeps its colour (FR-007):
  // Vega blue-white, Antares orange-red. No instant in these views has both in open space, so each
  // is checked against its own side of neutral.
  for (const [iso, star, bluer] of [
    ['2026-12-24T18:00:00.000Z', 'Vega', true],
    ['2026-12-25T00:00:00.000Z', 'Antares', false],
  ] as const) {
    test(`draws ${star} in its true colour (US3)`, async ({ page, setJourneyTime }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openSky(page, setJourneyTime, iso);
      const at = await locate(page, star);
      if (!at) throw new Error(`${star} not located`);
      expect(at.visibility).toBe(1);
      // Only the map's own drawing: the controls and panels may sit over the star.
      await page.addStyleTag({
        content:
          'body * { visibility: hidden !important; } .maplibregl-canvas { visibility: visible !important; }',
      });
      const [spot] = await spots(page, [at]);
      if (!spot) throw new Error('no pixels');
      const red = spot.peak[0] - spot.ringRgb[0];
      const blue = spot.peak[2] - spot.ringRgb[2];
      expect(blue).toBeGreaterThan(20);
      if (bluer) expect(red / blue).toBeLessThan(1);
      else expect(red / blue).toBeGreaterThan(1.15);
    });
  }

  test('adds the Milky Way behind the stars in high quality (US3)', async ({
    page,
    setJourneyTime,
  }) => {
    // The globe starts in high quality and asks for the picture on its first frame. Several
    // software-WebGL workers at once may later judge the frames slow and drop to low quality
    // (which releases the picture), so the download is asserted, not the final plan.
    const loaded: number[] = [];
    page.on('response', (response) => {
      if (response.url().includes('milky-way')) loaded.push(response.status());
    });
    const map = await openSky(page, setJourneyTime, EVENING);
    await expect.poll(() => loaded).toEqual([200]);
    if ((await map.getAttribute('data-quality')) === 'high') {
      expect((await sky(page))?.plan).toEqual({ stars: true, milkyWay: true, twinkle: true });
      await expect.poll(async () => (await sky(page))?.milkyWayReady).toBe(true);
    }
  });

  test('keeps the stars when the Milky Way picture fails (FR-012)', async ({
    page,
    setJourneyTime,
  }) => {
    let refused = 0;
    await page.route('**/milky-way*.webp', (route) => {
      refused++;
      return route.abort();
    });
    const map = await openSky(page, setJourneyTime, EVENING);
    await expect.poll(() => refused).toBeGreaterThan(0);
    // Asked for once, not again on every frame (independent review of aec335a). A quality drop and
    // return would legitimately ask again, so the count is checked while quality stays high.
    const qualityBefore = await map.getAttribute('data-quality');
    await page.waitForTimeout(1500);
    if (qualityBefore === 'high' && (await map.getAttribute('data-quality')) === 'high') {
      expect(refused).toBe(1);
    }
    const state = await sky(page);
    expect(state?.milkyWayReady).toBe(false);
    expect(state?.drawn).toBe(true);
  });

  test('keeps still stars and no Milky Way with reduced motion (US4)', async ({
    page,
    setJourneyTime,
  }) => {
    const pictures: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('milky-way')) pictures.push(request.url());
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSky(page, setJourneyTime, EVENING);
    expect((await sky(page))?.plan).toEqual({ stars: true, milkyWay: false, twinkle: false });
    // The same instant twice gives the same sky (SC-006).
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.clock.runFor(1500);
    const clip = { x: 760, y: 120, width: 360, height: 180 };
    // Under a loaded machine a late tile or light transition may still repaint once; the sky
    // itself has nothing that changes, so two shots in a row match once the map has settled.
    let same = false;
    for (let attempt = 0; attempt < 6 && !same; attempt++) {
      const first = await page.screenshot({ clip });
      await page.waitForTimeout(500);
      same = (await page.screenshot({ clip })).equals(first);
    }
    expect(same).toBe(true);
    expect(pictures).toEqual([]);
  });

  test('draws nothing on the flat map and comes back on the globe (FR-013, FR-015)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await openSky(page, setJourneyTime, EVENING);
    await page.getByTestId('view-2d').click();
    await expect(map).toHaveAttribute('data-view', '2d');
    await expect.poll(async () => (await sky(page))?.drawn).toBe(false);
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    await expect.poll(async () => (await sky(page))?.drawn).toBe(true);
  });

  test('comes back after the browser resets the map graphics (FR-015)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await openSky(page, setJourneyTime, EVENING);
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.maplibregl-canvas');
      const ext = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if (!ext) throw new Error('WEBGL_lose_context unavailable');
      ext.loseContext();
      setTimeout(() => {
        ext.restoreContext();
      }, 500);
    });
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect.poll(async () => (await sky(page))?.drawn, { timeout: 20_000 }).toBe(true);
    expect((await sky(page))?.stars).toBeGreaterThan(4_000);
  });
});
