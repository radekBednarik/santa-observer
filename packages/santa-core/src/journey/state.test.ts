import { describe, expect, it } from 'vitest';
import { getJourneyState } from './state.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc } from '../route/times.ts';
import { greatCircleDistanceKm } from '../geo/geo.ts';
import { buildRouteFixture } from '../test-utils/route-fixture.ts';

const Y = 2026;
const route = parseRoute(buildRouteFixture());
const last = route.stops.length - 1;
const departure = departureUtc(route, Y);
const finish = returnUtc(route, Y);
const state = (t: number) => getJourneyState(route, Y, t);
const giftsUpTo = (index: number) =>
  route.stops.slice(0, index + 1).reduce((sum, stop) => sum + stop.gifts, 0);
const totalGifts = giftsUpTo(last);

describe('getJourneyState phases and boundaries', () => {
  it('is pre-departure at home before departure', () => {
    const s = state(departure - 1);
    expect(s.phase).toBe('pre-departure');
    expect(s.position).toEqual(route.home);
    expect(s.lastStopIndex).toBe(-1);
    expect(s.nextStopIndex).toBe(0);
    expect(s.nextArrivalUtc).toBe(arrivalUtc(route, Y, 0));
    expect(s.stopsVisited).toBe(0);
    expect(s.giftsDelivered).toBe(0);
    expect(s.departureUtc).toBe(departure);
    expect(s.returnUtc).toBe(finish);
  });

  it('is in-flight at home exactly at departure', () => {
    const s = state(departure);
    expect(s.phase).toBe('in-flight');
    expect(s.position).toEqual(route.home);
    expect(s.lastStopIndex).toBe(-1);
    expect(s.nextStopIndex).toBe(0);
    expect(s.stopsVisited).toBe(0);
  });

  it('is at-stop exactly at an arrival, with the stop counted as visited', () => {
    const i = 42;
    const s = state(arrivalUtc(route, Y, i));
    expect(s.phase).toBe('at-stop');
    expect(s.position).toEqual({ lat: route.stops[i]!.lat, lon: route.stops[i]!.lon });
    expect(s.lastStopIndex).toBe(i);
    expect(s.nextStopIndex).toBe(i + 1);
    expect(s.nextArrivalUtc).toBe(arrivalUtc(route, Y, i + 1));
    expect(s.stopsVisited).toBe(i + 1);
    expect(s.giftsDelivered).toBe(giftsUpTo(i));
  });

  it('counts the stop only from its arrival instant (1 ms before is still in flight)', () => {
    const i = 42;
    const s = state(arrivalUtc(route, Y, i) - 1);
    expect(s.phase).toBe('in-flight');
    expect(s.stopsVisited).toBe(i);
    expect(s.giftsDelivered).toBe(giftsUpTo(i - 1));
    expect(s.nextStopIndex).toBe(i);
  });

  it('is in-flight toward the next stop exactly at arrival plus dwell', () => {
    const i = 42;
    const s = state(departFromStopUtc(route, Y, i));
    expect(s.phase).toBe('in-flight');
    expect(s.position).toEqual({ lat: route.stops[i]!.lat, lon: route.stops[i]!.lon });
    expect(s.lastStopIndex).toBe(i);
    expect(s.nextStopIndex).toBe(i + 1);
  });

  it('is still at the stop 1 ms before the dwell ends', () => {
    const s = state(departFromStopUtc(route, Y, 42) - 1);
    expect(s.phase).toBe('at-stop');
    expect(s.lastStopIndex).toBe(42);
  });

  it('is halfway along the great circle halfway through a leg', () => {
    const i = 42;
    const start = departFromStopUtc(route, Y, i);
    const end = arrivalUtc(route, Y, i + 1);
    const s = state((start + end) / 2);
    const a = route.stops[i]!;
    const b = route.stops[i + 1]!;
    const total = greatCircleDistanceKm(a, b);
    expect(greatCircleDistanceKm(a, s.position)).toBeCloseTo(total / 2, 1);
    expect(greatCircleDistanceKm(s.position, b)).toBeCloseTo(total / 2, 1);
  });

  it('heads home on the last leg with no next stop and the return time as next arrival', () => {
    const s = state(departFromStopUtc(route, Y, last) + 1000);
    expect(s.phase).toBe('in-flight');
    expect(s.lastStopIndex).toBe(last);
    expect(s.nextStopIndex).toBeNull();
    expect(s.nextArrivalUtc).toBe(finish);
    expect(s.stopsVisited).toBe(route.stops.length);
  });

  it('leaves the last stop for home exactly at its departure time', () => {
    const s = state(departFromStopUtc(route, Y, last));
    expect(s.phase).toBe('in-flight');
    expect(s.lastStopIndex).toBe(last);
    expect(s.nextStopIndex).toBeNull();
    expect(s.nextArrivalUtc).toBe(finish);
  });

  it('is still in flight 1 ms before returning home', () => {
    const s = state(finish - 1);
    expect(s.phase).toBe('in-flight');
    expect(s.nextArrivalUtc).toBe(finish);
  });

  it('marks the last stop with no next stop while Santa is there', () => {
    const s = state(arrivalUtc(route, Y, last));
    expect(s.phase).toBe('at-stop');
    expect(s.nextStopIndex).toBeNull();
    expect(s.nextArrivalUtc).toBe(finish);
  });

  it.each([0, 1, 86_400_000])('is returned at home %i ms after returnUtc', (delta) => {
    const s = state(finish + delta);
    expect(s.phase).toBe('returned');
    expect(s.position).toEqual(route.home);
    expect(s.lastStopIndex).toBe(last);
    expect(s.nextStopIndex).toBeNull();
    expect(s.nextArrivalUtc).toBeNull();
    expect(s.stopsVisited).toBe(route.stops.length);
    expect(s.giftsDelivered).toBe(totalGifts);
  });
});

describe('getJourneyState input safety', () => {
  it('rejects a NaN instant and a non-integer year', () => {
    expect(() => state(Number.NaN)).toThrow(RangeError);
    expect(() => getJourneyState(route, 2026.5, departure)).toThrow(RangeError);
    expect(() => getJourneyState(route, Number.NaN, departure)).toThrow(RangeError);
  });

  it('never returns the route home object itself as a position', () => {
    for (const t of [departure - 1, departure, finish]) {
      expect(state(t).position).not.toBe(route.home);
    }
  });
});

describe('getJourneyState properties across the whole journey', () => {
  it('is deterministic: same inputs give deep-equal outputs', () => {
    for (const t of [departure - 5, departure + 123_456, finish - 7, finish + 9]) {
      expect(state(t)).toEqual(state(t));
    }
  });

  it('never decreases stopsVisited or giftsDelivered (sampled every 60 s)', () => {
    let previous = state(departure - 60_000);
    for (let t = departure; t <= finish + 60_000; t += 60_000) {
      const s = state(t);
      expect(s.stopsVisited).toBeGreaterThanOrEqual(previous.stopsVisited);
      expect(s.giftsDelivered).toBeGreaterThanOrEqual(previous.giftsDelivered);
      previous = s;
    }
  });

  it('moves less than 50 km per second everywhere, incl. polar and antimeridian legs', () => {
    let previous = state(departure).position;
    let maxStep = 0;
    for (let t = departure + 1000; t <= finish; t += 1000) {
      const position = state(t).position;
      maxStep = Math.max(maxStep, greatCircleDistanceKm(previous, position));
      previous = position;
    }
    expect(maxStep).toBeLessThan(50);
  });

  it('keeps headingDeg within 0..360 (sampled every 60 s)', () => {
    for (let t = departure - 60_000; t <= finish + 60_000; t += 60_000) {
      const { headingDeg } = state(t);
      expect(headingDeg).toBeGreaterThanOrEqual(0);
      expect(headingDeg).toBeLessThan(360);
    }
  });

  it('points toward the first stop (due south) before departure', () => {
    expect(state(departure - 60_000).headingDeg).toBeCloseTo(180, 6);
  });

  it('heads due south when leaving the North Pole', () => {
    expect(state(departure + 1000).headingDeg).toBeCloseTo(180, 6);
  });
});
