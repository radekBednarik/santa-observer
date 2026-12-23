// Deterministic time for e2e tests (quickstart.md "Validation scenarios").
import { test as base, expect, type Page } from '@playwright/test';
import type { SantaDebugState } from '../src/app/ticker.ts';
import {
  GUIDE_KEY as APP_GUIDE_KEY,
  GUIDE_VERSION as APP_GUIDE_VERSION,
} from '../src/guide/guideStorage.ts';

export interface SantaFixtures {
  /**
   * Start the journey clock at `iso`: installs Playwright's fake clock in the page (Date,
   * timers, performance; time keeps flowing) and answers /api/time with the page's own fake
   * time, so server time and page time stay identical, also after `page.clock.fastForward`.
   * Call before `page.goto`.
   */
  setJourneyTime: (iso: string) => Promise<void>;
  /** Wait for the app to publish its state and return it. */
  santaState: () => Promise<SantaDebugState>;
  /**
   * Automatic: serve /config.json pointing at OpenFreeMap and answer every OpenFreeMap request
   * (TileJSON, vector tiles, glyphs) locally with an empty basemap, so the gating suite never depends on the network (Constitution III). Routes a
   * test registers on the page take precedence (e.g. to simulate a tile outage). Set
   * E2E_REAL_TILES=1 to use the real tile service instead. Satellite imagery (specs/004) is
   * stubbed the same way, with a tiny green JPEG for every tile.
   */
  stubTiles: undefined;
  /**
   * Option: open the app as a first-time visitor (nothing saved). Off by default: every test
   * starts from the 2D night map with Follow Santa on and Behind Santa off, the setup the suite
   * was written against, saved as a returning visitor's preferences (specs/007 FR-023 made the
   * first visit open on the satellite globe behind Santa; see first-visit.spec.ts).
   */
  firstVisit: boolean;
  /** Automatic: saves those preferences before each page load unless `firstVisit` is set. */
  seedPreferences: undefined;
  /**
   * Option: the how-to-use guide counts as already seen (specs/013), so it never covers the app.
   * On by default; guide.spec.ts turns it off to test the first-visit guide.
   */
  guideSeen: boolean;
  /** Automatic: remembers the guide version before each page load while `guideSeen` is set. */
  seedGuideSeen: undefined;
  /**
   * Automatic: the page finishes drawing one frame before it starts the next. The map is drawn in
   * software here, slower than the page asks for frames; unchecked, they pile up for many seconds,
   * and every click, wheel step and screenshot waits behind them.
   */
  finishFrames: undefined;
  /**
   * Option: the app may judge its frames slow and switch to low quality (src/map/quality.ts). Off by
   * default: in software they are slow, and the suite tests what visitors with a graphics card see.
   */
  judgeFrames: boolean;
  /** Automatic: turns that judgement off unless `judgeFrames` is set. */
  keepQuality: undefined;
}

const PREFERENCES_KEY = 'santa-observer:prefs:v1';
/** specs/013 contracts/guide-ui.md: the guide version a visitor has seen, as the app stores it. */
export const GUIDE_KEY = APP_GUIDE_KEY;
export const GUIDE_VERSION = String(APP_GUIDE_VERSION);
/** The suite's starting setup (the first-visit defaults before specs/007). */
/** Snow off: the overlay would only add drawing load to every other spec (festive.spec.ts). */
const SUITE_PREFERENCES = {
  view: '2d',
  follow: true,
  basemap: 'night',
  chase: false,
  sound: true,
  // Off: megabytes of music would load in every other spec (music.spec.ts).
  music: false,
  snow: false,
  // Off: landmark tiles would open by themselves over other specs (auto-landmarks.spec.ts).
  autoLandmarks: false,
};

const TILES_ORIGIN = 'https://tiles.openfreemap.org';
/** The default imagery host (allowed by the default MAP_CONNECT_SRC). */
export const IMAGERY_ORIGIN = 'https://tiles.maps.eox.at';
export const IMAGERY_ATTRIBUTION = 'Test imagery';
/** An 8x8 green JPEG (287 bytes): a valid raster tile. */
const IMAGERY_TILE = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQABE//9k=',
  'base64',
);
const TILEJSON = {
  tilejson: '3.0.0',
  tiles: [`${TILES_ORIGIN}/stub/{z}/{x}/{y}.pbf`],
  minzoom: 0,
  maxzoom: 14,
  attribution: 'Test tiles',
  vector_layers: ['water', 'park', 'boundary', 'place'].map((id) => ({ id, fields: {} })),
};

export const test = base.extend<SantaFixtures>({
  firstVisit: [false, { option: true }],
  guideSeen: [true, { option: true }],
  judgeFrames: [false, { option: true }],
  keepQuality: [
    async ({ context, judgeFrames }, use) => {
      if (!judgeFrames) {
        await context.addInitScript(() => {
          window.__SANTA_MIN_FPS__ = 0;
        });
      }
      await use(undefined);
    },
    { auto: true },
  ],
  seedGuideSeen: [
    async ({ context, guideSeen }, use) => {
      if (guideSeen) {
        // Only when nothing is saved, like the preferences above.
        await context.addInitScript(
          ([key, value]) => {
            if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
          },
          [GUIDE_KEY, GUIDE_VERSION] as const,
        );
      }
      await use(undefined);
    },
    { auto: true },
  ],
  seedPreferences: [
    async ({ context, firstVisit }, use) => {
      if (!firstVisit) {
        // Only when nothing is saved: preferences a test changes survive its reloads.
        await context.addInitScript(
          ([key, value]) => {
            if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
          },
          [PREFERENCES_KEY, JSON.stringify(SUITE_PREFERENCES)] as const,
        );
      }
      await use(undefined);
    },
    { auto: true },
  ],
  finishFrames: [
    async ({ context }, use) => {
      // Not while measuring the frame rate (E2E_PERF): waiting would be part of the result.
      if (process.env.E2E_PERF !== '1') {
        await context.addInitScript(() => {
          const contexts = new Set<WebGL2RenderingContext>();
          // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its canvas below
          const getContext = HTMLCanvasElement.prototype.getContext as (
            this: HTMLCanvasElement,
            ...args: unknown[]
          ) => RenderingContext | null;
          HTMLCanvasElement.prototype.getContext = function (
            this: HTMLCanvasElement,
            ...args: unknown[]
          ) {
            const made = getContext.apply(this, args);
            if (made instanceof WebGL2RenderingContext) contexts.add(made);
            return made;
          } as typeof HTMLCanvasElement.prototype.getContext;
          const pixel = new Uint8Array(4);
          // The browser's own frames, also while a test holds the page's clock.
          const nextFrame = window.requestAnimationFrame.bind(window);
          const finish = () => {
            for (const gl of contexts) {
              if (gl.isContextLost()) continue;
              // Reading a pixel back waits for everything drawn so far.
              const target = gl.getParameter(
                gl.READ_FRAMEBUFFER_BINDING,
              ) as WebGLFramebuffer | null;
              const buffer = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
              gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
              gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
              gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
              gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target);
              gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
            }
            nextFrame(finish);
          };
          nextFrame(finish);
        });
      }
      await use(undefined);
    },
    { auto: true },
  ],
  stubTiles: [
    async ({ context }, use) => {
      if (process.env.E2E_REAL_TILES !== '1') {
        await context.route(`${TILES_ORIGIN}/**`, (route) => {
          const url = new URL(route.request().url());
          if (url.pathname === '/planet') {
            return route.fulfill({ contentType: 'application/json', json: TILEJSON });
          }
          // An empty body is a valid empty vector tile (and would be an empty glyph range; with no
          // label features, glyphs are not requested).
          return route.fulfill({ contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
        });
        await context.route(`${IMAGERY_ORIGIN}/**`, (route) =>
          route.fulfill({ contentType: 'image/jpeg', body: IMAGERY_TILE }),
        );
        // The app's tile settings, fixed to the stubbed host. The served CSP must still allow that
        // host (the default MAP_CONNECT_SRC does): the browser checks CSP before routing.
        await context.route('**/config.json', (route) =>
          route.fulfill({
            contentType: 'application/json',
            headers: { 'cache-control': 'no-cache' },
            json: {
              tilesUrl: `${TILES_ORIGIN}/planet`,
              glyphsUrl: `${TILES_ORIGIN}/fonts/{fontstack}/{range}.pbf`,
              attribution: 'Test tiles',
              imageryUrl: `${IMAGERY_ORIGIN}/stub/{z}/{y}/{x}.jpg`,
              imageryAttribution: IMAGERY_ATTRIBUTION,
              imageryMaxZoom: 14,
            },
          }),
        );
      }
      await use(undefined);
    },
    { auto: true },
  ],
  setJourneyTime: async ({ page }, use) => {
    await use(async (iso) => {
      const start = Date.parse(iso);
      if (Number.isNaN(start)) throw new Error(`Invalid ISO time: ${iso}`);
      await page.route('**/api/time', async (route) => {
        const serverTimeMs = await page.evaluate(() => Date.now());
        await route.fulfill({
          contentType: 'application/json',
          headers: { 'cache-control': 'no-store' },
          body: JSON.stringify({ serverTimeMs }),
        });
      });
      await page.clock.install({ time: start });
    });
    // A time request still being answered must not fail a test that has just ended.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  },
  santaState: async ({ page }, use) => {
    await use(() => readSantaState(page));
  },
});

export async function readSantaState(page: Page): Promise<SantaDebugState> {
  await page.waitForFunction(() => window.__SANTA_STATE__ !== undefined);
  return page.evaluate(() => window.__SANTA_STATE__ as SantaDebugState);
}

export { expect };

/**
 * Move the page's clock on by `ms` and draw only the last moments. `clock.runFor` draws every frame
 * on the way, seconds of work per second in software: keep it for tests about those frames.
 */
export async function jumpClock(page: Page, ms: number) {
  await page.clock.fastForward(ms - 100);
  await page.clock.runFor(100);
}
