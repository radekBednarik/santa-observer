// Natural turns on the real route (specs/006 SC-001 to SC-005), sampled once per second.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  getJourneyState,
  greatCircleDistanceKm,
  initialBearingDeg,
  legGeometries,
  MAX_BANK_DEG,
  parseRoute,
  returnUtc,
} from '@santa/core';

const route = parseRoute(
  JSON.parse(readFileSync(new URL('../data/route.json', import.meta.url), 'utf8')),
);
const Y = 2026;
const departure = departureUtc(route, Y);
const finish = returnUtc(route, Y);
const state = (t: number) => getJourneyState(route, Y, t);
const turn = (from: number, to: number) => {
  const d = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

describe('natural turns on the committed route', () => {
  it('never turns more than 30° between samples 1 s apart (SC-001)', () => {
    let previous = state(departure - 1000).headingDeg;
    let worst = 0;
    for (let t = departure; t <= finish + 1000; t += 1000) {
      const h = state(t).headingDeg;
      worst = Math.max(worst, Math.abs(turn(previous, h)));
      previous = h;
    }
    expect(worst).toBeLessThanOrEqual(30);
  });

  it('keeps every arrival instant and stop duration (SC-002)', () => {
    route.stops.forEach((_, i) => {
      const arrival = arrivalUtc(route, Y, i);
      expect(state(arrival - 1).phase).toBe('in-flight');
      expect(state(arrival).phase).toBe('at-stop');
      expect(state(arrival).stopsVisited).toBe(i + 1);
      expect(state(departFromStopUtc(route, Y, i) - 1).phase).toBe('at-stop');
      expect(state(departFromStopUtc(route, Y, i)).phase).toBe('in-flight');
    });
    expect(state(finish).phase).toBe('returned');
  });

  it('finishes every departure arc within the first quarter of the flight (SC-003)', () => {
    for (const leg of legGeometries(route)) {
      expect(leg.arcKm / leg.totalKm).toBeLessThanOrEqual(0.25);
    }
  });

  it('faces the direction of travel in flight, within 2° (SC-004)', () => {
    let worst = 0;
    for (let t = departure; t < finish; t += 1000) {
      const s = state(t);
      if (s.phase !== 'in-flight' || s.nextArrivalUtc === null) continue;
      if (t + 50 >= s.nextArrivalUtc) continue;
      if (90 - Math.abs(s.position.lat) < 0.01) continue; // within ~1 km of a pole
      const ahead = state(t + 50).position;
      if (greatCircleDistanceKm(s.position, ahead) < 1e-6) continue;
      worst = Math.max(worst, Math.abs(turn(s.headingDeg, initialBearingDeg(s.position, ahead))));
    }
    expect(worst).toBeLessThanOrEqual(2);
  });

  it('banks within ±15° and only in flight (SC-005)', () => {
    let banked = 0;
    for (let t = departure - 1000; t <= finish + 1000; t += 1000) {
      const s = state(t);
      expect(Math.abs(s.bankDeg)).toBeLessThanOrEqual(MAX_BANK_DEG);
      if (s.phase !== 'in-flight') expect(s.bankDeg).toBe(0);
      if (s.bankDeg !== 0) banked++;
    }
    expect(banked).toBeGreaterThan(0);
  });
});
