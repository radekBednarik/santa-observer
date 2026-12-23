// Natural turns between stops (specs/006): Santa keeps his direction through a stop, swings onto
// the next course on a departure arc, and the 3D sleigh leans into the turn.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// Khartoum: arrival 22:30:30Z, 20 s stop, then a 49° right turn on a ~5 s departure arc.
const BEFORE_KHARTOUM = '2026-12-24T22:30:20.000Z';
/** Mid-leg towards Khartoum, as in sleigh-model.spec.ts. */
const MID_LEG_TO_KHARTOUM = '2026-12-24T22:27:30.000Z';
const ARRIVAL_MS = Date.parse('2026-12-24T22:30:30.000Z');
const TAKE_OFF_MS = Date.parse('2026-12-24T22:30:50.000Z');

const angleBetween = (a: number, b: number) =>
  Math.abs(((((b - a + 180) % 360) + 360) % 360) - 180);

interface Sample {
  now: number;
  heading: number;
  drawn: number;
  bank: number;
  modelBank: number | null;
}

const sample = (page: Page) =>
  page.evaluate((): Sample => ({
    now: window.__SANTA_STATE__?.nowUtc ?? Number.NaN,
    heading: window.__SANTA_STATE__?.headingDeg ?? Number.NaN,
    drawn: window.__SANTA_HEADING__ ?? Number.NaN,
    bank: window.__SANTA_STATE__?.bankDeg ?? Number.NaN,
    modelBank: window.__SANTA_MODEL__?.bankDeg ?? null,
  }));

/** Freeze time, then step it in `stepMs` increments until `untilMs`, sampling each step. */
async function stepThrough(page: Page, untilMs: number, stepMs: number): Promise<Sample[]> {
  // A margin, so a busy page cannot run past the pause point before it is set.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.clock.runFor(100);
  const samples = [await sample(page)];
  expect(Number.isFinite(samples[0]!.now)).toBe(true);
  const maxSteps = Math.ceil((untilMs - samples[0]!.now) / stepMs) + 5;
  while (samples.at(-1)!.now < untilMs) {
    expect(samples.length, 'journey time advances with the clock').toBeLessThanOrEqual(maxSteps);
    // One frame per step: drawing every frame in between takes minutes in software.
    await page.clock.fastForward(stepMs);
    const next = await sample(page);
    expect(Number.isFinite(next.now)).toBe(true);
    samples.push(next);
  }
  return samples;
}

test.describe('natural turns', () => {
  test.use({ viewport: { width: 960, height: 600 } });
  test.slow();

  test('keeps the direction through a stop and turns gently after take-off (US1, SC-001)', async ({
    page,
    setJourneyTime,
  }) => {
    await setJourneyTime(BEFORE_KHARTOUM);
    await page.goto('./');
    await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');

    const samples = await stepThrough(page, TAKE_OFF_MS + 10_000, 250);
    for (let i = 1; i < samples.length; i++) {
      // At most 30°/s, measured over 250 ms (computed and drawn heading alike).
      expect(angleBetween(samples[i - 1]!.heading, samples[i]!.heading)).toBeLessThanOrEqual(7.5);
      expect(angleBetween(samples[i - 1]!.drawn, samples[i]!.drawn)).toBeLessThanOrEqual(7.5);
    }
    const approach = samples.find((s) => s.now < ARRIVAL_MS)!;
    const parked = samples.filter((s) => s.now >= ARRIVAL_MS && s.now < TAKE_OFF_MS);
    expect(parked.length).toBeGreaterThan(10);
    for (const s of parked) expect(angleBetween(s.heading, approach.heading)).toBeLessThan(1);
    // After the arc Santa faces a clearly different course (a right turn of about 49°).
    const after = samples.at(-1)!;
    expect(angleBetween(after.heading, approach.heading)).toBeGreaterThan(40);
  });

  test('leans the 3D sleigh into the turn and levels it while parked (US2, SC-005)', async ({
    page,
    setJourneyTime,
  }) => {
    // Start mid-leg so the globe and the model have time to load before the stop.
    await setJourneyTime(MID_LEG_TO_KHARTOUM);
    await page.goto('./');
    const map = page.getByTestId('map');
    await expect(map).toHaveAttribute('data-journey-ready', 'true');
    await page.getByTestId('view-3d').click();
    await expect(map).toHaveAttribute('data-view', '3d');
    await expect(map).toHaveAttribute('data-santa-model-shown', 'true');

    // Software WebGL is slow on CI: jump straight to each instant and draw a few frames there,
    // instead of rendering every frame in between.
    const targets = {
      parkedEarly: ARRIVAL_MS + 5_000,
      parkedLate: ARRIVAL_MS + 15_000,
      arcA: TAKE_OFF_MS + 1_500,
      arcB: TAKE_OFF_MS + 2_500,
      arcC: TAKE_OFF_MS + 3_500,
      straight: TAKE_OFF_MS + 9_000,
    };
    const at: Record<string, Sample> = {};
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.clock.runFor(100);
    const start = await sample(page);
    expect(start.now, 'loaded before Santa reached Khartoum').toBeLessThan(targets.parkedEarly);
    for (const [name, target] of Object.entries(targets)) {
      const { now } = await sample(page);
      await page.clock.fastForward(target - 100 - now);
      await page.clock.runFor(100);
      at[name] = await sample(page);
    }

    for (const name of ['parkedEarly', 'parkedLate', 'straight']) {
      expect(at[name]!.bank, name).toBe(0);
      expect(at[name]!.modelBank, name).toBe(0);
    }
    const arc = [at.arcA!, at.arcB!, at.arcC!];
    // Khartoum's turn is to the right: the sleigh leans right (positive), at most 15°.
    expect(arc.some((s) => (s.modelBank ?? 0) > 1)).toBe(true);
    for (const s of arc) {
      expect(s.modelBank ?? 0).toBeGreaterThanOrEqual(0);
      expect(s.modelBank ?? 0).toBeLessThanOrEqual(15);
    }
  });
});
