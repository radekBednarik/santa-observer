import type { Page } from '@playwright/test';
import { bringerRoute, departureUtc } from '@santa/core';
import { expect, test } from './fixtures.ts';
import { screenPoint } from './mercator.ts';
import { journeyRoute } from './route.ts';

// specs/015-day-night-terminator (contracts/daynight.md, quickstart.md). Tiles and imagery are
// stubbed (an empty night map, a flat green satellite tile), so the only brightness differences on
// the map come from the day/night shading.

/** Christmas Eve 10:00 UTC: the sun over East Africa (≈ −23.4°, 30°), the date line in night. */
const MORNING = '2026-12-24T10:00:00.000Z';
const VIEWPORT = { width: 1280, height: 800 };

type Rgb = [number, number, number];
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The colours of screen pixels, decoded in the page from a screenshot (no image dependency). */
async function pixels(page: Page, points: { x: number; y: number }[]): Promise<Rgb[]> {
  const shot = await page.screenshot();
  const png = shot.toString('base64');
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
      return at.map(({ x, y }) => {
        // A 5x5 average: robust to a stray label or stop dot.
        const block = context.getImageData(Math.round(x) - 2, Math.round(y) - 2, 5, 5).data;
        const sum: [number, number, number] = [0, 0, 0];
        for (let i = 0; i < block.length; i += 4) {
          sum[0] += block[i] ?? 0;
          sum[1] += block[i + 1] ?? 0;
          sum[2] += block[i + 2] ?? 0;
        }
        const n = block.length / 4;
        return [sum[0] / n, sum[1] / n, sum[2] / n] as [number, number, number];
      });
    },
    { data: png, at: points },
  );
}

/** Open the flat map zoomed out to the whole world, not following Santa. */
async function openWorld(page: Page, setJourneyTime: (iso: string) => Promise<void>) {
  await setJourneyTime(MORNING);
  await page.setViewportSize(VIEWPORT);
  await page.goto('./');
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-journey-ready', 'true');
  await page.getByTestId('follow-button').click();
  await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'false');
  // MapLibre's keyboard zoom-out, down to the minimum zoom.
  await map.locator('canvas').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Minus');
  await expect.poll(() => page.evaluate(() => window.__SANTA_MAP_ZOOM__ ?? 99)).toBeLessThan(1.6);
  // Wait until the queued zoom animations have ended: the camera must be still when sampled.
  const camera = () =>
    page.evaluate(() => JSON.stringify([window.__SANTA_MAP_ZOOM__, window.__SANTA_MAP_CENTER__]));
  let before = await camera();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(400);
    const after = await camera();
    if (after === before) break;
    before = after;
  }
  return map;
}

async function toScreen(page: Page, lat: number, lon: number) {
  const { center, zoom } = await page.evaluate(() => ({
    center: window.__SANTA_MAP_CENTER__ ?? [0, 0],
    zoom: window.__SANTA_MAP_ZOOM__ ?? 0,
  }));
  const [centerLon = 0, centerLat = 0] = center;
  // The world copy nearest the centre (the zoomed-out flat map repeats the world).
  const near = lon + 360 * Math.round((centerLon - lon) / 360);
  return screenPoint({ lat, lon: near }, { lon: centerLon, lat: centerLat }, zoom, VIEWPORT);
}

test.describe('day and night (specs/015)', () => {
  test('shows the night side darker and the day side lighter on the night map (US1, FR-006)', async ({
    page,
    setJourneyTime,
  }) => {
    const map = await openWorld(page, setJourneyTime);
    // The sun of the shown instant, for tests (contracts/daynight.md).
    await expect(map).toHaveAttribute('data-subsolar', /^-23\.4,(29|30)\.\d$/);
    const day = await toScreen(page, -15, 30);
    const night = await toScreen(page, 0, -120);
    const [dayColour, nightColour] = (await pixels(page, [day, night])) as [Rgb, Rgb];
    // At least 15% luminance difference (Clarification Q2).
    expect(luminance(dayColour)).toBeGreaterThan(luminance(nightColour) * 1.15);
  });

  test('darkens satellite imagery at night (US1, FR-004)', async ({ page, setJourneyTime }) => {
    const map = await openWorld(page, setJourneyTime);
    await page.getByTestId('basemap-satellite').click();
    await expect(map).toHaveAttribute('data-basemap', 'satellite');
    await page.waitForTimeout(800);
    const day = await toScreen(page, -15, 30);
    const night = await toScreen(page, 0, -120);
    const [dayColour, nightColour] = (await pixels(page, [day, night])) as [Rgb, Rgb];
    // Full night keeps about 15-25% of the imagery's brightness.
    expect(luminance(nightColour)).toBeLessThan(luminance(dayColour) * 0.4);
  });

  test('is continuous across the date line (FR-009)', async ({ page, setJourneyTime }) => {
    await openWorld(page, setJourneyTime);
    const west = await toScreen(page, 0, 179.5);
    // Just east of the date line, in the same world copy as `west`.
    const east = {
      x: west.x + 2 * ((await toScreen(page, 0, 0.5)).x - (await toScreen(page, 0, 0)).x),
      y: west.y,
    };
    const day = await toScreen(page, -15, 30);
    const [w, e, d] = (await pixels(page, [west, east, day])) as [Rgb, Rgb, Rgb];
    // Both sides of the date line are in the same night, darker than the day side.
    expect(Math.abs(luminance(w) - luminance(e))).toBeLessThan(6);
    expect(luminance(w)).toBeLessThan(luminance(d));
  });

  test('keeps the gift-giver and the journey above the shading (FR-010)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(MORNING);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
    const order = ((await page.getByTestId('map').getAttribute('data-layer-order')) ?? '').split(
      ',',
    );
    const at = (id: string) => order.indexOf(id);
    // The base layer under the borders and labels, the top one above them (labels dim less),
    // and every journey layer above both (contracts/daynight.md "Layer order").
    expect(at('daynight-base')).toBeGreaterThan(at('park'));
    expect(at('daynight-base')).toBeLessThan(at('country-border'));
    expect(at('daynight-top')).toBeGreaterThan(at('city-label'));
    for (const journey of ['travelled-glow', 'travelled', 'visited-gifts', 'home', 'santa']) {
      expect(at(journey)).toBeGreaterThan(at('daynight-top'));
    }
    await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('NASA Black Marble');
  });

  test('requests no city lights in low quality (FR-008, SC-007)', async ({
    page,
    setJourneyTime,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const lights: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('night-lights')) lights.push(request.url());
    });
    await setJourneyTime(MORNING);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await expect(map).toHaveAttribute('data-quality', 'low');
    await expect(map).toHaveAttribute('data-subsolar', /^-23\.4,/);
    await page.waitForTimeout(1500);
    expect(lights).toEqual([]);
  });

  test('loads the city lights in high quality (FR-007)', async ({ page, setJourneyTime }) => {
    const lights = page.waitForRequest((request) => request.url().includes('night-lights'));
    await setJourneyTime(MORNING);
    await page.goto('./');
    expect((await lights).url()).toContain('textures/night-lights.jpg');
  });
});

test.describe('day and night on the globe (specs/015 US2, US4)', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  /** Mean luminance of a ring of ground points around the screen centre (the home is there). */
  async function groundAround(page: Page) {
    const { width, height } = { width: 960, height: 600 };
    const points = [-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) => ({ x: width / 2 + sx * 180, y: height / 2 + sy * 120 })),
    );
    const colours = await pixels(page, points);
    return colours.reduce((sum, c) => sum + luminance(c), 0) / colours.length;
  }

  async function openHome(
    page: Page,
    setJourneyTime: (iso: string) => Promise<void>,
    at: number,
    jezisek: boolean,
  ) {
    await setJourneyTime(new Date(at).toISOString());
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    if (jezisek) await page.getByTestId('bringer-jezisek').click();
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model', 'ready');
    await expect(map).toHaveAttribute('data-home', 'drawn');
    // Stay over the home when time moves on (the camera would follow the gift-giver away).
    await page.getByTestId('follow-button').click();
    await expect(page.getByTestId('follow-button')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('basemap-satellite').click();
    await page.waitForTimeout(1500);
    return map;
  }

  test("shades Ježíšek's Bethlehem by the real local sun", async ({ page, setJourneyTime }) => {
    const departure = departureUtc(bringerRoute(journeyRoute, 'jezisek'), 2026);
    // An hour before he leaves (03:00 UTC, 05:00 in Bethlehem): night.
    await openHome(page, setJourneyTime, departure - 3_600_000, true);
    const night = await groundAround(page);
    // Midday in Bethlehem on Christmas Eve, his home waiting for him: day.
    await page.clock.setSystemTime(Date.parse('2026-12-24T10:00:00Z'));
    await page.waitForTimeout(1500);
    const day = await groundAround(page);
    expect(night).toBeLessThan(day * 0.5);
    // The stable itself is in the midday sun (FR-011).
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_LIGHTING__?.home?.keyIntensity))
      .toBeGreaterThan(1.5);
  });

  test('lights the team by the sun where it flies, and applies each daylight tick (US2, US3)', async ({
    page,
    setJourneyTime,
  }) => {
    // Christmas Eve 22:00 UTC: Santa over Finland, deep in the night.
    await setJourneyTime('2026-12-24T22:00:00.000Z');
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    // No direct sunlight, moonlit sky light (FR-011, FR-012).
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_LIGHTING__?.team))
      .toEqual({ keyIntensity: 0, skyIntensity: expect.closeTo(0.9, 3) as unknown as number });
    const tick = await page.evaluate(() => window.__SANTA_DAYNIGHT__);
    // The halo's sun (FR-017) and the gifts' dimming (FR-015) were applied.
    expect(tick?.light?.[2]).toBeGreaterThan(0);
    const visited = Number(await map.getAttribute('data-visited-gifts'));
    expect(visited).toBeGreaterThan(0);
    // The last gift delivered is near Santa: in the night.
    expect(tick?.giftDaylight[visited - 1]).toBe(0);
    // The glow is at its night strength where Santa is, the end of the path (FR-016).
    const glow = JSON.stringify(tick?.glow);
    expect(glow).toContain('line-progress');
    expect(glow).toMatch(/0\.7\)"\]$/);
  });

  test('keeps the globe in high quality with day and night drawn (FR-020, SC-006)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime('2026-12-24T22:00:00.000Z');
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await page.getByTestId('basemap-satellite').click();
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');
    // The quality monitor skips a 5 s warm-up window and then judges 5 s windows: after three
    // windows a slow frame rate would have switched the map to low quality for good.
    await page.waitForTimeout(16_000);
    await expect(map).toHaveAttribute('data-quality', 'high');
  });

  test("keeps Santa's home readable in polar night (US4)", async ({ page, setJourneyTime }) => {
    const departure = departureUtc(journeyRoute, 2026);
    const map = await openHome(page, setJourneyTime, departure - 3_600_000, false);
    await expect(map).toHaveAttribute('data-home-phase', 'parked');
    // Polar night: no sun, but the home's brighter moonlit floor (US4).
    await expect
      .poll(() => page.evaluate(() => window.__SANTA_LIGHTING__?.home))
      .toEqual({ keyIntensity: 0, skyIntensity: expect.closeTo(1.3, 3) as unknown as number });
    // The home and the parked team near the screen centre are lit (moonlight, windows, tree):
    // the brightest spot of a grid around it is far from black.
    const grid = [-60, -30, 0, 30, 60].flatMap((dx) =>
      [-80, -50, -20, 10].map((dy) => ({ x: 480 + dx, y: 300 + dy })),
    );
    const brightest = Math.max(...(await pixels(page, grid)).map(luminance));
    expect(brightest).toBeGreaterThan(120);
  });
});
