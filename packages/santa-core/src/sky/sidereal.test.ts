import { describe, expect, it } from 'vitest';
import { siderealAngleDeg, SIDEREAL_DAY_MS } from './sidereal.ts';

describe('siderealAngleDeg', () => {
  it('is 280.46062° at J2000.0 (2000-01-01 12:00 UT)', () => {
    expect(siderealAngleDeg(Date.UTC(2000, 0, 1, 12))).toBeCloseTo(280.46062, 4);
  });

  it("matches Meeus' example 12.a (1987-04-10 0h UT: 13h10m46.3668s)", () => {
    const expected = (13 + 10 / 60 + 46.3668 / 3600) * 15;
    expect(siderealAngleDeg(Date.UTC(1987, 3, 10))).toBeCloseTo(expected, 4);
  });

  it('turns about 90.25° in 6 hours of UTC', () => {
    const start = Date.UTC(2026, 11, 24, 18);
    const turn = siderealAngleDeg(start + 6 * 3_600_000) - siderealAngleDeg(start);
    expect(((turn % 360) + 360) % 360).toBeCloseTo(90.2464, 3);
  });

  it('comes back to the same angle after one sidereal day', () => {
    const start = Date.UTC(2026, 11, 24, 3, 17);
    const back = siderealAngleDeg(start + SIDEREAL_DAY_MS) - siderealAngleDeg(start);
    expect(Math.abs(((back + 180) % 360) - 180)).toBeLessThan(0.001);
  });

  it('stays in [0, 360)', () => {
    for (let h = 0; h < 48; h += 0.7) {
      const angle = siderealAngleDeg(Date.UTC(2026, 11, 24) + h * 3_600_000);
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThan(360);
    }
  });
});
