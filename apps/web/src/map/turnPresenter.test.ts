import { describe, expect, it } from 'vitest';
import { GROUNDED, NO_ENCOUNTER, NO_REFRESHMENT, type JourneyState } from '@santa/core';
import {
  BANK_EASE_DEG_PER_S,
  createTurnPresenter,
  HEADING_EASE_DEG_PER_S,
} from './turnPresenter.ts';

const base: JourneyState = {
  phase: 'in-flight',
  position: { lat: 10, lon: 20 },
  headingDeg: 90,
  bankDeg: 0,
  lastStopIndex: 3,
  nextStopIndex: 4,
  nextArrivalUtc: 1_000,
  stopsVisited: 4,
  giftsDelivered: 100,
  overLand: false,
  departureUtc: 0,
  returnUtc: 2_000,
  refreshment: NO_REFRESHMENT,
  encounter: NO_ENCOUNTER,
  flight: GROUNDED,
};
const at = (headingDeg: number, bankDeg = 0, extra: Partial<JourneyState> = {}): JourneyState => ({
  ...base,
  ...extra,
  headingDeg,
  bankDeg,
});
const turn = (from: number, to: number) => {
  const d = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

describe('createTurnPresenter (specs/006 FR-010)', () => {
  it('shows the computed values on the first frame', () => {
    const p = createTurnPresenter();
    expect(p.present(at(200, 7), 1_000)).toEqual(at(200, 7));
  });

  it('passes everything but heading and bank through unchanged, including position jumps', () => {
    const p = createTurnPresenter();
    p.present(at(90), 0);
    const jumped = at(270, 0, { position: { lat: -40, lon: 100 }, stopsVisited: 99 });
    const shown = p.present(jumped, 16);
    expect(shown.position).toEqual({ lat: -40, lon: 100 });
    expect(shown.stopsVisited).toBe(99);
    expect(shown.headingDeg).not.toBe(270);
  });

  it('turns a 180° jump the short way and settles within 0.5 s at 60 fps (SC-006)', () => {
    const p = createTurnPresenter();
    p.present(at(10), 0);
    let shown = at(10);
    let settledAt = Number.POSITIVE_INFINITY;
    for (let frame = 1; frame <= 60; frame++) {
      const t = frame * (1000 / 60);
      shown = p.present(at(190), t);
      if (settledAt === Number.POSITIVE_INFINITY && shown.headingDeg === 190) settledAt = t;
    }
    expect(settledAt).toBeLessThanOrEqual(500);
    expect(shown.headingDeg).toBe(190);
  });

  it('wraps across north', () => {
    const p = createTurnPresenter();
    p.present(at(350), 0);
    const shown = p.present(at(20), 1000 / 60);
    // Moves clockwise through 0, not back through 180.
    expect(turn(350, shown.headingDeg)).toBeGreaterThan(0);
    expect(shown.headingDeg).toBeGreaterThanOrEqual(0);
    expect(shown.headingDeg).toBeLessThan(360);
  });

  it('never lags behind normal turning (a few degrees per second)', () => {
    const p = createTurnPresenter();
    for (let frame = 0; frame <= 120; frame++) {
      const heading = (90 + frame * 0.5) % 360; // 30°/s at 60 fps
      expect(p.present(at(heading, 10), frame * (1000 / 60)).headingDeg).toBe(heading);
    }
  });

  it('limits bank changes to BANK_EASE_DEG_PER_S', () => {
    const p = createTurnPresenter();
    p.present(at(90, 0), 0);
    const shown = p.present(at(90, 15), 100);
    expect(shown.bankDeg).toBeCloseTo((BANK_EASE_DEG_PER_S * 100) / 1000, 9);
    expect(HEADING_EASE_DEG_PER_S).toBeGreaterThanOrEqual(360);
  });

  it('holds on a zero or negative frame interval and restarts after reset()', () => {
    const p = createTurnPresenter();
    p.present(at(0), 100);
    expect(p.present(at(180), 100).headingDeg).toBe(0);
    expect(p.present(at(180), 50).headingDeg).toBe(0);
    p.reset();
    expect(p.present(at(180), 60).headingDeg).toBe(180);
  });

  it('ignores a non-finite value instead of keeping it', () => {
    const p = createTurnPresenter();
    p.present(at(90), 0);
    expect(p.present(at(Number.NaN), 16).headingDeg).toBeNaN();
    expect(p.present(at(95), 32).headingDeg).toBe(95);
  });
});
