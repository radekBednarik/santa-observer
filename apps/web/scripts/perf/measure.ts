// Processor-load measurement (specs/019 FR-012, contracts/perf-cli.md): opens a copy of the app in
// headless Chromium, plays fixed journey scenarios, records a performance trace of each and prints
// the median processor time per second of the page's main thread and of the map's background
// threads (Web Workers), plus the journey updates per second.
//
// Graphics work is excluded on purpose: headless Chromium draws WebGL in software (SwiftShader) in
// its GPU process, which a visitor's graphics card does instead (research R2, R3).
//
// Usage (from apps/web): pnpm perf [--url http://localhost:4173/] [--runs 5] [--seconds 8]
//   [--warmup 6] [--scenario 2d-late,3d-late] [--hz 144] [--width 640]
//   [--height 400]
//   [--json out.json]
import { chromium, type Browser } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { median, summariseTrace, type TraceEvent } from './trace.ts';

declare global {
  interface Window {
    /** Journey updates so far, counted by the measurement's init script. */
    __PERF_FRAMES__?: number;
  }
}

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4173/' },
    runs: { type: 'string', default: '5' },
    seconds: { type: 'string', default: '8' },
    warmup: { type: 'string', default: '6' },
    scenario: { type: 'string' },
    // Simulated display refresh rate: animation frames come from a timer at this rate (R3).
    hz: { type: 'string' },
    // Small by default: software WebGL must not be what limits the frame rate (research R3).
    width: { type: 'string', default: '640' },
    height: { type: 'string', default: '400' },
    json: { type: 'string' },
  },
});

interface Scenario {
  view: '2d' | '3d';
  /** The journey moment, as UTC ms. */
  at: number;
  snow: boolean;
  /** Landmark tiles open by themselves (specs/022); off unless given. */
  autoLandmarks?: boolean;
}

interface Sample {
  mainMsPerS: number;
  workerMsPerS: number;
  totalMsPerS: number;
  fps: number;
  stopsVisited: number | undefined;
}

/** Journey moments, as a fake server time: the app trusts /api/time (specs/001 FR-006). */
const EARLY = Date.parse('2026-12-24T12:30:00.000Z');
const LATE = Date.parse('2026-12-25T06:00:00.000Z');
/** Over the Mediterranean, more than ten landmarks in view. */
const LANDMARKS = Date.parse('2026-12-24T22:20:30.000Z');

/** Ten seconds into a fighter jet escort's act (specs/024); the act lasts another 50 s. */
const ENCOUNTER = Date.parse('2026-12-24T16:59:33.000Z');

/** Fixed scenarios (contracts/perf-cli.md). */
const SCENARIOS: Record<string, Scenario> = {
  '2d-early': { view: '2d', at: EARLY, snow: false },
  '2d-late': { view: '2d', at: LATE, snow: false },
  '3d-early': { view: '3d', at: EARLY, snow: false },
  '3d-late': { view: '3d', at: LATE, snow: false },
  '2d-late-snow': { view: '2d', at: LATE, snow: true },
  // Landmark tiles do not open in the phone layout: give these --width 1280 --height 720.
  '3d-landmarks-off': { view: '3d', at: LANDMARKS, snow: false },
  '3d-landmarks-on': { view: '3d', at: LANDMARKS, snow: false, autoLandmarks: true },
  // A funny encounter beside the team (specs/024 SC-005).
  '3d-encounter': { view: '3d', at: ENCOUNTER, snow: false },
};

const TILES_ORIGIN = 'https://tiles.openfreemap.org';
const IMAGERY_ORIGIN = 'https://tiles.maps.eox.at';
const TILEJSON = {
  tilejson: '3.0.0',
  tiles: [`${TILES_ORIGIN}/stub/{z}/{x}/{y}.pbf`],
  minzoom: 0,
  maxzoom: 14,
  vector_layers: ['water', 'park', 'boundary', 'place'].map((id) => ({ id, fields: {} })),
};
const TRACE_CATEGORIES = [
  'toplevel',
  'disabled-by-default-devtools.timeline',
  'devtools.timeline',
  '__metadata',
];

/**
 * A display refreshing `hz` times per second (research R3): requestAnimationFrame callbacks run
 * together on a timer at that rate, with the frame time as their timestamp, as a browser on such
 * a display would run them. Runs in the page, before its own scripts.
 */
function simulateDisplay(hz: number): void {
  const period = 1000 / hz;
  let queue = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  // The frame time of the last tick; ticks are exactly one period apart (or skip whole periods
  // when the page was too busy), whatever the timer's rounding.
  let last = performance.now();
  let scheduled = false;
  const tick = () => {
    scheduled = false;
    const behind = Math.floor((performance.now() - last) / period);
    last += Math.max(1, behind) * period;
    const due = queue;
    queue = new Map();
    for (const callback of due.values()) {
      try {
        callback(last);
      } catch (error) {
        setTimeout(() => {
          throw error;
        });
      }
    }
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(tick, Math.max(0, last + period - performance.now()));
  };
  window.requestAnimationFrame = (callback) => {
    const id = nextId++;
    queue.set(id, callback);
    schedule();
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    queue.delete(id);
  };
}

async function runOnce(browser: Browser, name: string, scenario: Scenario): Promise<Sample> {
  const context = await browser.newContext({
    viewport: { width: Number(values.width), height: Number(values.height) },
  });
  try {
    const offset = scenario.at - Date.now();
    if (values.hz !== undefined) await context.addInitScript(simulateDisplay, Number(values.hz));
    await context.addInitScript(
      ({ view, snow, autoLandmarks }) => {
        // The script also runs in the initial blank document, which has no storage.
        if (location.protocol === 'about:') return;
        localStorage.setItem(
          'santa-observer:prefs:v1',
          JSON.stringify({
            view,
            follow: true,
            basemap: 'night',
            chase: false,
            sound: false,
            snow,
            autoLandmarks,
          }),
        );
        localStorage.setItem('santa-observer:guide:v', '1');
        // Count journey updates: the ticker publishes its state once per update (ticker.ts).
        let state: unknown;
        window.__PERF_FRAMES__ = 0;
        Object.defineProperty(window, '__SANTA_STATE__', {
          configurable: true,
          get: () => state,
          set: (value: unknown) => {
            state = value;
            window.__PERF_FRAMES__ = (window.__PERF_FRAMES__ ?? 0) + 1;
          },
        });
      },
      {
        view: scenario.view,
        snow: scenario.snow,
        autoLandmarks: scenario.autoLandmarks ?? false,
      },
    );
    // An empty basemap and fixed settings, as in the e2e suite: the network never adds noise.
    await context.route(`${TILES_ORIGIN}/**`, (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/planet') return route.fulfill({ json: TILEJSON });
      return route.fulfill({ contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
    });
    await context.route(`${IMAGERY_ORIGIN}/**`, (route) => route.fulfill({ status: 404 }));
    await context.route('**/config.json', (route) =>
      route.fulfill({
        json: {
          tilesUrl: `${TILES_ORIGIN}/planet`,
          glyphsUrl: `${TILES_ORIGIN}/fonts/{fontstack}/{range}.pbf`,
          attribution: 'Test tiles',
          imageryUrl: `${IMAGERY_ORIGIN}/stub/{z}/{y}/{x}.jpg`,
          imageryAttribution: 'Test imagery',
          imageryMaxZoom: 14,
        },
      }),
    );
    await context.route('**/api/time', (route) =>
      route.fulfill({
        headers: { 'cache-control': 'no-store' },
        json: { serverTimeMs: Date.now() + offset },
      }),
    );

    const page = await context.newPage();
    await page.goto(values.url);
    try {
      await page.waitForSelector('[data-journey-ready="true"]', { timeout: 60_000 });
      if (scenario.view === '3d') {
        await page.waitForSelector('[data-santa-model="ready"]', { timeout: 60_000 });
      }
    } catch {
      throw new Error(`${name}: the journey or the 3D figure never became ready`);
    }
    await page.waitForTimeout(Number(values.warmup) * 1000);

    const cdp = await context.newCDPSession(page);
    const events: TraceEvent[] = [];
    cdp.on('Tracing.dataCollected', ({ value }) => {
      for (const event of value) events.push(event as unknown as TraceEvent);
    });
    const done = new Promise<void>((resolve) => {
      cdp.once('Tracing.tracingComplete', () => {
        resolve();
      });
    });
    const framesBefore = await page.evaluate(() => window.__PERF_FRAMES__ ?? 0);
    await cdp.send('Tracing.start', {
      traceConfig: { includedCategories: TRACE_CATEGORIES, recordMode: 'recordAsMuchAsPossible' },
      transferMode: 'ReportEvents',
    });
    const started = Date.now();
    await page.waitForTimeout(Number(values.seconds) * 1000);
    const framesAfter = await page.evaluate(() => window.__PERF_FRAMES__ ?? 0);
    const elapsed = (Date.now() - started) / 1000;
    await cdp.send('Tracing.end');
    await done;
    const stopsVisited = await page.evaluate(() => window.__SANTA_STATE__?.stopsVisited);

    const threads = summariseTrace(events);
    // A trace without main-thread work means the trace format changed, not an idle app.
    if (threads.mainMs === 0 || threads.spanMs === 0) {
      throw new Error(
        `${name}: the trace holds no main-thread tasks (${String(events.length)} events)`,
      );
    }
    const span = threads.spanMs / 1000;
    return {
      mainMsPerS: threads.mainMs / span,
      workerMsPerS: threads.workerMs / span,
      totalMsPerS: (threads.mainMs + threads.workerMs) / span,
      fps: (framesAfter - framesBefore) / elapsed,
      stopsVisited,
    };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const names = values.scenario ? values.scenario.split(',') : Object.keys(SCENARIOS);
  const runs = Number(values.runs);
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const results: Record<string, unknown> = {};
  try {
    for (const name of names) {
      const scenario = SCENARIOS[name];
      if (!scenario) throw new Error(`Unknown scenario: ${name}`);
      const samples: Sample[] = [];
      for (let i = 0; i < runs; i++) samples.push(await runOnce(browser, name, scenario));
      const pick = (key: 'mainMsPerS' | 'workerMsPerS' | 'totalMsPerS' | 'fps') =>
        samples.map((s) => s[key]);
      const totals = pick('totalMsPerS');
      const total = median(totals);
      const result = {
        runs,
        hz: values.hz === undefined ? null : Number(values.hz),
        mainMsPerS: median(pick('mainMsPerS')),
        workerMsPerS: median(pick('workerMsPerS')),
        totalMsPerS: total,
        totalSpreadPct: ((Math.max(...totals) - Math.min(...totals)) / total) * 100,
        fps: median(pick('fps')),
        stopsVisited: samples[0]?.stopsVisited,
      };
      results[name] = result;
      const ms = (value: number) => value.toFixed(1).padStart(6);
      console.log(
        [
          name.padEnd(14),
          `main ${ms(result.mainMsPerS)} ms/s`,
          `workers ${ms(result.workerMsPerS)} ms/s`,
          `total ${ms(result.totalMsPerS)} ms/s`,
          `(spread ${result.totalSpreadPct.toFixed(0)} %)`,
          `${result.fps.toFixed(1)} fps`,
          `stops ${String(result.stopsVisited)}`,
        ].join('  '),
      );
    }
  } finally {
    await browser.close();
  }
  if (values.json) writeFileSync(values.json, `${JSON.stringify(results, null, 2)}\n`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
