import { describe, expect, it } from 'vitest';
import { createFrameGate } from './frameGate.ts';

const SIXTY = 1000 / 60;
const THIRTY = 1000 / 30;

/** Updates per second on a display of `hz` with ±`jitterMs` frame-time noise (seeded). */
function updatesPerSecond(intervalMs: number, hz: number, jitterMs = 1, seconds = 10): number {
  const gate = createFrameGate({ intervalMs });
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let runs = 0;
  for (let i = 0; i < hz * seconds; i++) {
    const now = (i * 1000) / hz + (random() - 0.5) * 2 * jitterMs;
    if (gate.shouldRun(now)) runs++;
  }
  return runs / seconds;
}

describe('createFrameGate (specs/019 research R4)', () => {
  it('runs the first frame', () => {
    expect(createFrameGate({ intervalMs: SIXTY }).shouldRun(1234)).toBe(true);
  });

  it('skips a frame that comes sooner than the interval less the 2 ms tolerance', () => {
    const gate = createFrameGate({ intervalMs: SIXTY });
    gate.shouldRun(0);
    expect(gate.shouldRun(SIXTY - 2.5)).toBe(false);
    expect(gate.shouldRun(SIXTY - 1.5)).toBe(true);
  });

  it('keeps its cadence: an early frame does not push the next one later', () => {
    const gate = createFrameGate({ intervalMs: 20 });
    gate.shouldRun(0);
    expect(gate.shouldRun(19)).toBe(true); // cadence point now 20, not 19
    expect(gate.shouldRun(38.5)).toBe(true); // 18.5 after the cadence point: within tolerance
  });

  it('restarts the cadence from now after a long gap instead of catching up', () => {
    const gate = createFrameGate({ intervalMs: 20 });
    gate.shouldRun(0);
    expect(gate.shouldRun(500)).toBe(true);
    expect(gate.shouldRun(510)).toBe(false);
    expect(gate.shouldRun(520)).toBe(true);
  });

  it('runs the next frame after reset()', () => {
    const gate = createFrameGate({ intervalMs: SIXTY });
    gate.shouldRun(0);
    gate.reset();
    expect(gate.shouldRun(1)).toBe(true);
  });

  it('applies a new interval from the current cadence point', () => {
    const gate = createFrameGate({ intervalMs: SIXTY });
    gate.shouldRun(0);
    gate.setInterval(THIRTY);
    expect(gate.shouldRun(20)).toBe(false);
    expect(gate.shouldRun(THIRTY)).toBe(true);
  });

  it.each([60, 75, 90, 120, 144, 165, 240])(
    'holds 60 updates per second on a %i Hz display with frame jitter',
    (hz) => {
      expect(updatesPerSecond(SIXTY, hz)).toBeCloseTo(60, 0);
    },
  );

  it.each([60, 75, 90, 120, 144, 240])('holds 30 updates per second on a %i Hz display', (hz) => {
    expect(updatesPerSecond(THIRTY, hz)).toBeCloseTo(30, 0);
  });

  it.each([30, 50, 60])('drops no frame on a %i Hz display under a 60 cap', (hz) => {
    expect(updatesPerSecond(SIXTY, hz)).toBe(hz);
  });
});
