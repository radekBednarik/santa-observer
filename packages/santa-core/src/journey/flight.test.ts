import { describe, expect, it } from 'vitest';
import {
  AIR_DROP_ALTITUDE_FACTOR,
  AIR_DROP_SPEED_FACTOR,
  flightReadout,
  GROUNDED,
  MAX_CRUISE_ALTITUDE_M,
  MIN_CRUISE_ALTITUDE_M,
  type FlightInput,
} from './flight.ts';

const S = 1000;
const H = 3600 * S;
/** A long leg: 2,000 km in one hour (cruise 2,000 km/h, 10,000 m). */
const long: FlightInput = { legKm: 2000, legMs: H, elapsedMs: 0 };
const at = (input: FlightInput, elapsedMs: number) => flightReadout({ ...input, elapsedMs });

describe('flightReadout: ground and cruise', () => {
  it('GROUNDED is zero and frozen', () => {
    expect(GROUNDED).toEqual({ speedKmh: 0, altitudeM: 0 });
    expect(Object.isFrozen(GROUNDED)).toBe(true);
  });

  it('is zero at take-off and at landing', () => {
    expect(at(long, 0)).toEqual({ speedKmh: 0, altitudeM: 0 });
    expect(at(long, H)).toEqual({ speedKmh: 0, altitudeM: 0 });
  });

  it('cruises at the even map speed and the leg-length altitude mid-leg', () => {
    const r = at(long, H / 2);
    expect(r.speedKmh).toBeCloseTo(2000, 9);
    expect(r.altitudeM).toBe(MAX_CRUISE_ALTITUDE_M);
  });

  it('cruise altitude is 10 m per km, clamped to 300..10,000 m', () => {
    const cruiseAlt = (legKm: number) => at({ legKm, legMs: H, elapsedMs: 0 }, H / 2).altitudeM;
    expect(cruiseAlt(20)).toBe(MIN_CRUISE_ALTITUDE_M);
    expect(cruiseAlt(500)).toBeCloseTo(5000, 9);
    expect(cruiseAlt(1000)).toBeCloseTo(10_000, 9);
    expect(cruiseAlt(40_000)).toBe(MAX_CRUISE_ALTITUDE_M);
  });

  it('ramps over at most 2 minutes', () => {
    const r60 = at(long, 60 * S);
    expect(r60.speedKmh).toBeGreaterThan(0);
    expect(r60.speedKmh).toBeLessThan(2000);
    expect(r60.speedKmh).toBeCloseTo(1000, 9); // smoothstep(0.5) = 0.5
    expect(at(long, 120 * S).speedKmh).toBeCloseTo(2000, 9);
    expect(at(long, H - 120 * S).altitudeM).toBeCloseTo(10_000, 9);
    expect(at(long, H - 60 * S).altitudeM).toBeCloseTo(5000, 9);
  });

  it('ramps over a third of a short flight so climb and descent fit', () => {
    const hop: FlightInput = { legKm: 3, legMs: 30 * S, elapsedMs: 0 };
    const cruise = 3 / (30 / 3600);
    for (const t of [10, 15, 20]) expect(at(hop, t * S).speedKmh).toBeCloseTo(cruise, 9);
    expect(at(hop, 5 * S).speedKmh).toBeCloseTo(cruise / 2, 9);
    expect(at(hop, 25 * S).altitudeM).toBeCloseTo(MIN_CRUISE_ALTITUDE_M / 2, 9);
  });

  it('clamps out-of-range times to the ground and never gives NaN', () => {
    expect(at(long, -5 * S)).toEqual(GROUNDED);
    expect(at(long, H + 5 * S)).toEqual(GROUNDED);
    const tiny = flightReadout({ legKm: 0, legMs: 1, elapsedMs: 0.5 });
    expect(Number.isNaN(tiny.speedKmh)).toBe(false);
    expect(Number.isNaN(tiny.altitudeM)).toBe(false);
  });
});

describe('flightReadout: pit stop splits the leg in two flight parts', () => {
  // 1 h leg with a 3-minute pit stop starting 20 minutes after take-off.
  const pit = { startMs: 20 * 60 * S, durationMs: 180 * S };
  const leg: FlightInput = { legKm: 2000, legMs: H, elapsedMs: 0, pit };
  const cruise = 2000 / ((H - pit.durationMs) / H);

  it('is grounded inside the parked window and at its edges', () => {
    for (const t of [pit.startMs, pit.startMs + 90 * S, pit.startMs + pit.durationMs]) {
      expect(at(leg, t)).toEqual(GROUNDED);
    }
  });

  it('cruises at the flown-time speed in each part', () => {
    expect(at(leg, 10 * 60 * S).speedKmh).toBeCloseTo(cruise, 9);
    expect(at(leg, 40 * 60 * S).speedKmh).toBeCloseTo(cruise, 9);
    expect(at(leg, 40 * 60 * S).altitudeM).toBe(MAX_CRUISE_ALTITUDE_M);
  });

  it('descends into the stand and climbs out of it', () => {
    expect(at(leg, pit.startMs - 60 * S).speedKmh).toBeCloseTo(cruise / 2, 9);
    expect(at(leg, pit.startMs + pit.durationMs + 60 * S).altitudeM).toBeCloseTo(5000, 9);
  });
});

describe('flightReadout: profile shape', () => {
  it('a short hop cruises lower than a long leg, but at least 300 m', () => {
    const hop = at({ legKm: 120, legMs: 20 * 60 * S, elapsedMs: 0 }, 10 * 60 * S).altitudeM;
    expect(hop).toBeLessThan(at(long, H / 2).altitudeM);
    expect(hop).toBeGreaterThanOrEqual(MIN_CRUISE_ALTITUDE_M);
  });

  it('rises monotonically in the climb and falls monotonically in the descent', () => {
    for (let t = 1; t <= 120; t += 1) {
      expect(at(long, t * S).altitudeM).toBeGreaterThanOrEqual(at(long, (t - 1) * S).altitudeM);
      expect(at(long, H - t * S).altitudeM).toBeGreaterThanOrEqual(
        at(long, H - (t - 1) * S).altitudeM,
      );
    }
  });
});

describe('flightReadout: air-drop dip', () => {
  const airDrop = { startMs: 30 * 60 * S, durationMs: 120 * S };
  const leg: FlightInput = { legKm: 2000, legMs: H, elapsedMs: 0, airDrop };

  it('holds at 60% speed and 70% altitude while the basket is down', () => {
    for (const s of [25, 60, 95]) {
      const r = at(leg, airDrop.startMs + s * S);
      expect(r.speedKmh).toBeCloseTo(2000 * AIR_DROP_SPEED_FACTOR, 9);
      expect(r.altitudeM).toBeCloseTo(10_000 * AIR_DROP_ALTITUDE_FACTOR, 9);
    }
  });

  it('eases down during the fly-in and back up during the fly-away', () => {
    const fly = at(leg, airDrop.startMs + 12.5 * S);
    expect(fly.speedKmh).toBeCloseTo(2000 * (1 - 0.4 * 0.5), 9);
    const away = at(leg, airDrop.startMs + 107.5 * S);
    expect(away.altitudeM).toBeCloseTo(10_000 * (1 - 0.3 * 0.5), 9);
  });

  it('is back at cruise after the air drop', () => {
    const r = at(leg, airDrop.startMs + 120 * S);
    expect(r.speedKmh).toBeCloseTo(2000, 9);
    expect(r.altitudeM).toBe(MAX_CRUISE_ALTITUDE_M);
    expect(at(leg, airDrop.startMs - S).speedKmh).toBeCloseTo(2000, 9);
  });

  it('takes the lower of the dip and the climb, never above the ramp alone', () => {
    const early: FlightInput = { ...long, airDrop: { startMs: 30 * S, durationMs: 120 * S } };
    for (let t = 0; t <= 200; t += 1) {
      const withDrop = at(early, t * S);
      const alone = at(long, t * S);
      expect(withDrop.speedKmh).toBeLessThanOrEqual(alone.speedKmh + 1e-9);
      expect(withDrop.altitudeM).toBeLessThanOrEqual(alone.altitudeM + 1e-9);
    }
  });
});
