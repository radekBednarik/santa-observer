import { describe, expect, it } from 'vitest';
import { bearingDiff, CHASE_MAX_DEG_PER_S, stepBearing, stepToward } from './camera.ts';

describe('bearingDiff', () => {
  it('is the shortest signed turn', () => {
    expect(bearingDiff(10, 30)).toBe(20);
    expect(bearingDiff(30, 10)).toBe(-20);
    expect(bearingDiff(170, -170)).toBe(20);
    expect(bearingDiff(-170, 170)).toBe(-20);
    expect(bearingDiff(0, 180)).toBe(180);
    expect(bearingDiff(0, -180)).toBe(180);
    expect(bearingDiff(350, 10)).toBe(20);
  });
});

describe('stepBearing', () => {
  it('turns the short way round across ±180', () => {
    const next = stepBearing(170, -170, 16);
    expect(next).toBeGreaterThan(170);
  });

  it('never overshoots and wraps into (-180, 180]', () => {
    let bearing = 170;
    for (let i = 0; i < 600; i += 1) {
      bearing = stepBearing(bearing, -170, 16);
      expect(bearing).toBeGreaterThan(-180);
      expect(bearing).toBeLessThanOrEqual(180);
      expect(Math.abs(bearingDiff(bearing, -170))).toBeLessThanOrEqual(20);
    }
    expect(bearing).toBeCloseTo(-170, 6);
  });

  it('settles within 5° of a 180° course change after 2 s at 60 fps (SC-003)', () => {
    let bearing = 0;
    for (let i = 0; i < 120; i += 1) bearing = stepBearing(bearing, 180, 1000 / 60);
    expect(Math.abs(bearingDiff(bearing, 180))).toBeLessThan(5);
  });

  it('is rate limited', () => {
    const step = Math.abs(bearingDiff(0, stepBearing(0, 179, 100)));
    expect(step).toBeLessThanOrEqual(CHASE_MAX_DEG_PER_S * 0.1 + 1e-9);
  });

  it('does nothing for a zero or negative frame time', () => {
    expect(stepBearing(10, 90, 0)).toBe(10);
    expect(stepBearing(10, 90, -5)).toBe(10);
    expect(stepBearing(10, 90, Number.NaN)).toBe(10);
  });
});

describe('stepToward', () => {
  it('moves by at most rate × dt without overshooting', () => {
    expect(stepToward(0, 50, 100, 60)).toBeCloseTo(6);
    expect(stepToward(48, 50, 100, 60)).toBe(50);
    expect(stepToward(50, 0, 100, 60)).toBeCloseTo(44);
    expect(stepToward(10, 50, 0, 60)).toBe(10);
    expect(stepToward(10, 50, Number.NaN, 60)).toBe(10);
  });
});
