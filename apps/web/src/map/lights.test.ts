import { describe, expect, it, vi } from 'vitest';
import {
  BULB_X,
  cachedLightsFrame,
  createLightsAnimator,
  LIGHTS_HEIGHT,
  LIGHTS_STEP_MS,
  LIGHTS_WIDTH,
  lightsFrame,
  wireY,
} from './lights.ts';

const pixel = (frame: ReturnType<typeof lightsFrame>, x: number, y: number) => {
  const i = (Math.round(y) * frame.width + Math.round(x)) * 4;
  const d = frame.data;
  return { r: d[i]!, g: d[i + 1]!, b: d[i + 2]!, a: d[i + 3]! };
};
const BULB_Y = 25;
const luminance = (p: { r: number; g: number; b: number }) =>
  0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b;
const brightest = (frame: ReturnType<typeof lightsFrame>) => {
  const values = BULB_X.map((x) => {
    const p = pixel(frame, x, BULB_Y);
    return Math.max(p.r, p.g, p.b) + luminance(p) * 0.01;
  });
  return values.indexOf(Math.max(...values));
};

describe('lightsFrame (specs/011 FR-017)', () => {
  it('is a 2x RGBA pattern of four bulbs', () => {
    const frame = lightsFrame(0, false);
    expect(frame.width).toBe(LIGHTS_WIDTH);
    expect(frame.height).toBe(LIGHTS_HEIGHT);
    expect(frame.data).toHaveLength(LIGHTS_WIDTH * LIGHTS_HEIGHT * 4);
    expect(BULB_X).toHaveLength(4);
    const gaps = BULB_X.slice(1).map((x, i) => x - (BULB_X[i] ?? 0));
    expect(new Set(gaps).size).toBe(1); // evenly spaced, also across the tile edge
    expect(BULB_X[0] + LIGHTS_WIDTH - BULB_X[3]).toBe(gaps[0]);
  });

  it('colours the bulbs red, green, gold and blue in that order', () => {
    const frame = lightsFrame(0, true);
    const [red, green, gold, blue] = BULB_X.map((x) => pixel(frame, x, BULB_Y));
    expect(red!.r).toBeGreaterThan(Math.max(red!.g, red!.b) + 60);
    expect(green!.g).toBeGreaterThan(Math.max(green!.r, green!.b) + 40);
    expect(Math.min(gold!.r, gold!.g)).toBeGreaterThan(gold!.b + 80);
    expect(blue!.b).toBeGreaterThan(Math.max(blue!.r, blue!.g) + 40);
  });

  it('strings them on a dark green wire that wraps seamlessly', () => {
    const frame = lightsFrame(0, true);
    const between = (BULB_X[0] + BULB_X[1]) / 2;
    const wire = pixel(frame, between, wireY(between));
    expect(wire.a).toBe(255);
    expect(wire.g).toBeGreaterThan(wire.r);
    expect(wire.g).toBeGreaterThan(wire.b);
    expect(luminance(wire)).toBeLessThan(110);
    expect(wireY(0)).toBeCloseTo(wireY(LIGHTS_WIDTH), 6);
    // Transparent away from the wire and bulbs.
    expect(pixel(frame, between, 1).a).toBe(0);
  });

  it('draws every bulb fully lit and still, whatever the step, when still', () => {
    const a = lightsFrame(0, true);
    expect(lightsFrame(5, true).data).toEqual(a.data);
    const levels = BULB_X.map((x) => {
      const p = pixel(a, x, BULB_Y);
      return Math.max(p.r, p.g, p.b);
    });
    for (const level of levels) expect(level).toBeGreaterThan(200);
  });

  it('chases the lit bulb towards Santa (+x along the path) one bulb per step', () => {
    for (let step = 0; step < 8; step++) {
      expect(brightest(lightsFrame(step, false))).toBe(step % 4);
      expect(lightsFrame(step + 1, false).data).not.toEqual(lightsFrame(step, false).data);
    }
  });

  it('repeats every 28 steps, so frames can be painted once and reused', () => {
    expect(cachedLightsFrame(3, false).data).toEqual(lightsFrame(31, false).data);
    expect(cachedLightsFrame(3, false)).toBe(cachedLightsFrame(31, false));
    expect(cachedLightsFrame(9, true).data).toEqual(lightsFrame(0, true).data);
  });

  it('changes at least twice a second (FR-018)', () => {
    expect(1000 / LIGHTS_STEP_MS).toBeGreaterThanOrEqual(2);
  });
});

describe('createLightsAnimator (specs/011 FR-018, FR-019)', () => {
  function setup() {
    const frames: [number, boolean][] = [];
    let tick: (() => void) | undefined;
    const cancel = vi.fn();
    const schedule = vi.fn((fn: () => void, ms: number) => {
      expect(ms).toBe(LIGHTS_STEP_MS);
      tick = fn;
      return cancel;
    });
    const animator = createLightsAnimator({
      setFrame: (step, still) => frames.push([step, still]),
      schedule,
    });
    return { animator, frames, schedule, cancel, tick: () => tick?.() };
  }

  it('steps through frames in high quality', () => {
    const env = setup();
    env.animator.setQuality('high');
    env.tick();
    env.tick();
    expect(env.frames).toEqual([
      [0, false],
      [1, false],
      [2, false],
    ]);
    env.animator.setQuality('high');
    expect(env.schedule).toHaveBeenCalledTimes(1);
  });

  it('stops on one still frame in low quality, and resumes', () => {
    const env = setup();
    env.animator.setQuality('high');
    env.animator.setQuality('low');
    expect(env.cancel).toHaveBeenCalledTimes(1);
    expect(env.frames.at(-1)).toEqual([0, true]);
    env.animator.setQuality('low');
    expect(env.frames.filter(([, still]) => still)).toHaveLength(1);
    env.animator.setQuality('high');
    expect(env.schedule).toHaveBeenCalledTimes(2);
  });

  it('stops for good when disposed', () => {
    const env = setup();
    env.animator.setQuality('high');
    env.animator.dispose();
    expect(env.cancel).toHaveBeenCalledTimes(1);
    env.animator.setQuality('high');
    expect(env.schedule).toHaveBeenCalledTimes(1);
  });
});
