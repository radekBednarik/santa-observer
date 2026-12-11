import { describe, expect, it } from 'vitest';
import { GROUNDED } from './flight.ts';
import { getJourneyState } from './state.ts';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc, departureUtc, returnUtc } from '../route/times.ts';
import { greatCircleDistanceKm, initialBearingDeg } from '../geo/geo.ts';
import { legGeometries, MAX_BANK_DEG, sampleLeg } from './leg.ts';
import { buildRefreshmentFixture, buildRouteFixture } from '../test-utils/route-fixture.ts';
import { refreshmentTimes, standPoints, type RefreshmentTime } from '../refreshment/times.ts';

const Y = 2026;
const route = parseRoute(buildRouteFixture());
const last = route.stops.length - 1;
const departure = departureUtc(route, Y);
const finish = returnUtc(route, Y);
const state = (t: number) => getJourneyState(route, Y, t);
const giftsUpTo = (index: number) =>
  route.stops.slice(0, index + 1).reduce((sum, stop) => sum + stop.gifts, 0);
const totalGifts = giftsUpTo(last);
const legs = legGeometries(route);
/** The North Pole on the first leg's meridian (research R6). */
const poleAtStart = { lat: 90, lon: route.stops[0]!.lon };
/** The North Pole on the flight home's meridian. */
const poleAtEnd = { lat: 90, lon: legs.at(-1)!.straightFrom.lon };
const turn = (from: number, to: number) => {
  const d = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

describe('getJourneyState phases and boundaries', () => {
  it('is pre-departure at home before departure', () => {
    const s = state(departure - 1);
    expect(s.phase).toBe('pre-departure');
    expect(s.position).toEqual(poleAtStart);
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
    expect(s.position).toEqual(poleAtStart);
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

  it('is halfway along the leg (arc and great circle) halfway through a flight', () => {
    const i = 42;
    const start = departFromStopUtc(route, Y, i);
    const end = arrivalUtc(route, Y, i + 1);
    const s = state((start + end) / 2);
    const leg = legs[i + 1]!;
    const expected = sampleLeg(leg, leg.totalKm / 2);
    expect(s.position).toEqual(expected.position);
    expect(s.headingDeg).toBe(expected.headingDeg);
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
    expect(s.position).toEqual(poleAtEnd);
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

describe('getJourneyState properties across the whole journey', { timeout: 60_000 }, () => {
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

/** The fixture with stop 51 moved 3 km north of stop 50 and reached 5 s after take-off. */
const hopRoute = parseRoute(
  buildRouteFixture({
    stops: (stops) =>
      stops.map((s, i) =>
        i === 51
          ? {
              ...s,
              lat: stops[50]!.lat + 0.03,
              lon: stops[50]!.lon,
              utcOffsetMinutes: stops[50]!.utcOffsetMinutes,
              arrivalOffsetSeconds: stops[50]!.arrivalOffsetSeconds + 25,
            }
          : s,
      ),
  }),
);

describe('getJourneyState turns (specs/006)', { timeout: 60_000 }, () => {
  const withArc = legs.findIndex((leg, k) => k > 1 && k < legs.length - 1 && leg.arc !== null);
  // Leg k starts at stop k-1.
  const arrive = (k: number) => arrivalUtc(route, Y, k - 1);
  const takeOff = (k: number) => departFromStopUtc(route, Y, k - 1);

  it('has arcs in the fixture and a pivot in the short-hop variant', () => {
    expect(withArc).toBeGreaterThan(1);
    expect(legGeometries(hopRoute)[51]!.pivot).not.toBeNull();
  });

  it('keeps the approach heading on landing (no jump at the arrival instant)', () => {
    const before = state(arrive(withArc) - 1).headingDeg;
    const at = state(arrive(withArc)).headingDeg;
    expect(Math.abs(turn(before, at))).toBeLessThan(0.01);
    expect(at).toBeCloseTo(legs[withArc - 1]!.arrivalHeadingDeg, 9);
  });

  it('holds position and heading while parked before an arc leg', () => {
    const a = state(arrive(withArc) + 1);
    const b = state(takeOff(withArc) - 1);
    expect(b.position).toEqual(a.position);
    expect(b.headingDeg).toBe(a.headingDeg);
    expect(a.bankDeg).toBe(0);
  });

  it('takes off in the arrival direction, banks on the arc and faces the next stop after it', () => {
    const leg = legs[withArc]!;
    const t0 = takeOff(withArc);
    const flight = arrivalUtc(route, Y, withArc) - t0;
    expect(state(t0).headingDeg).toBeCloseTo(leg.departureHeadingDeg, 9);
    const midArc = t0 + (flight * (leg.arcKm / 2)) / leg.totalKm;
    expect(Math.abs(state(midArc).bankDeg)).toBeGreaterThan(0);
    expect(Math.abs(state(midArc).bankDeg)).toBeLessThanOrEqual(MAX_BANK_DEG);
    const onStraight = state(t0 + flight * 0.6);
    expect(onStraight.bankDeg).toBe(0);
    expect(onStraight.headingDeg).toBeCloseTo(initialBearingDeg(onStraight.position, leg.to), 9);
  });

  it('pivots smoothly at the end of the stop before a short hop', () => {
    const hop = (t: number) => getJourneyState(hopRoute, Y, t);
    const { pivot } = legGeometries(hopRoute)[51]!;
    const t0 = departFromStopUtc(hopRoute, Y, 50);
    const pivotMs = pivot!.seconds * 1000;
    expect(hop(t0 - pivotMs - 1).headingDeg).toBeCloseTo(pivot!.fromDeg, 9);
    expect(hop(t0 - 1).phase).toBe('at-stop');
    expect(Math.abs(turn(hop(t0 - 1).headingDeg, pivot!.toDeg))).toBeLessThan(0.01);
    expect(hop(t0).headingDeg).toBeCloseTo(pivot!.toDeg, 9);
    const mid = hop(t0 - pivotMs / 2).headingDeg;
    expect(Math.abs(turn(pivot!.fromDeg, mid))).toBeGreaterThan(0);
    expect(Math.abs(turn(mid, pivot!.toDeg))).toBeGreaterThan(0);
    expect(hop(t0 - pivotMs / 2).bankDeg).toBe(0);
  });

  it('keeps the arrival heading after landing at the North Pole (no snap to north)', () => {
    const before = state(finish - 1).headingDeg;
    const after = state(finish).headingDeg;
    expect(Math.abs(turn(before, after))).toBeLessThan(0.01);
    expect(state(finish).position).toEqual(state(finish + 86_400_000).position);
    expect(Math.abs(state(finish - 1).position.lon - poleAtEnd.lon)).toBeLessThan(1e-6);
  });

  it('never turns more than 30° in one second across the whole night', () => {
    let previous = state(departure - 1000).headingDeg;
    let worst = 0;
    for (let t = departure; t <= finish + 1000; t += 1000) {
      const h = state(t).headingDeg;
      worst = Math.max(worst, Math.abs(turn(previous, h)));
      previous = h;
    }
    expect(worst).toBeLessThanOrEqual(30);
  });

  it('banks within ±MAX_BANK_DEG and only in flight', () => {
    for (let t = departure - 1000; t <= finish + 1000; t += 1000) {
      const s = state(t);
      expect(Math.abs(s.bankDeg)).toBeLessThanOrEqual(MAX_BANK_DEG);
      if (s.phase !== 'in-flight') expect(s.bankDeg).toBe(0);
    }
  });
});

describe('getJourneyState cost (specs/006 SC-007)', () => {
  // Deterministic (Constitution III): no timing. Per frame Santa must only sample the cached
  // geometry, never rebuild it.
  it('builds the leg geometry once per route and reuses it for every instant', () => {
    const big = parseRoute(buildRouteFixture({ countMultiplier: 2 }));
    const from = departureUtc(big, Y);
    getJourneyState(big, Y, from);
    const built = legGeometries(big);
    const span = returnUtc(big, Y) - from;
    for (let i = 0; i < 1000; i++) getJourneyState(big, Y, from + (span * i) / 1000);
    expect(legGeometries(big)).toBe(built);
    expect(getJourneyState(big, Y + 1, from)).toBeDefined();
    expect(legGeometries(big)).toBe(built); // year-independent: no rebuild for another season
  });
});

describe('getJourneyState in-flight gifts over land (specs/007)', { timeout: 60_000 }, () => {
  const SEA_LEG = 5;
  const FLIGHT_GIFTS = 1_000_003;
  const landRoute = parseRoute(
    buildRouteFixture({
      flightGifts: FLIGHT_GIFTS,
      landSpans: (n) => Array.from({ length: n }, (_, i) => (i === SEA_LEG ? [] : [[0.25, 0.75]])),
    }),
  );
  const at = (t: number) => getJourneyState(landRoute, Y, t);
  const stopTotal = landRoute.stops.reduce((sum, stop) => sum + stop.gifts, 0);
  const legStart = (k: number) =>
    k === 0 ? departureUtc(landRoute, Y) : departFromStopUtc(landRoute, Y, k - 1);
  const legEnd = (k: number) =>
    k < landRoute.stops.length ? arrivalUtc(landRoute, Y, k) : returnUtc(landRoute, Y);
  const legAt = (k: number, f: number) => legStart(k) + f * (legEnd(k) - legStart(k));

  it('is 0 before departure and exactly the world population after return', () => {
    expect(at(departureUtc(landRoute, Y) - 1).giftsDelivered).toBe(0);
    expect(at(returnUtc(landRoute, Y)).giftsDelivered).toBe(stopTotal + FLIGHT_GIFTS);
    expect(landRoute.worldPopulation.count).toBe(stopTotal + FLIGHT_GIFTS);
  });

  it('reaches the full in-flight share at the end of the last land span', () => {
    const k = landRoute.stops.length; // the flight home
    expect(at(legAt(k, 0.76)).giftsDelivered).toBe(stopTotal + FLIGHT_GIFTS);
    expect(at(legAt(k, 0.7)).giftsDelivered).toBeLessThan(stopTotal + FLIGHT_GIFTS);
  });

  it('climbs over land between stops, without an arrival', () => {
    const k = 40;
    const a = at(legAt(k, 0.4));
    const b = at(legAt(k, 0.6));
    expect(a.stopsVisited).toBe(b.stopsVisited);
    expect(b.giftsDelivered).toBeGreaterThan(a.giftsDelivered);
    expect(a.overLand).toBe(true);
  });

  it('stands still over sea', () => {
    const k = 40;
    expect(at(legAt(k, 0.1)).giftsDelivered).toBe(at(legAt(k, 0.2)).giftsDelivered);
    expect(at(legAt(k, 0.1)).overLand).toBe(false);
    expect(at(legAt(SEA_LEG, 0.3)).giftsDelivered).toBe(at(legAt(SEA_LEG, 0.7)).giftsDelivered);
    expect(at(legAt(SEA_LEG, 0.5)).overLand).toBe(false);
  });

  it('jumps by exactly the stop gifts on arrival', () => {
    const k = 40;
    const arrival = arrivalUtc(landRoute, Y, k);
    const jump = at(arrival).giftsDelivered - at(arrival - 1).giftsDelivered;
    expect(jump).toBe(landRoute.stops[k]!.gifts);
  });

  it('is not over land while parked or at home', () => {
    expect(at(arrivalUtc(landRoute, Y, 40) + 1000).overLand).toBe(false);
    expect(at(departureUtc(landRoute, Y) - 1).overLand).toBe(false);
    expect(at(returnUtc(landRoute, Y)).overLand).toBe(false);
  });

  it('never decreases, stays whole and moves on > 90% of over-land seconds (SC-002)', () => {
    const start = departureUtc(landRoute, Y) - 5000;
    const end = returnUtc(landRoute, Y) + 5000;
    let previous = at(start);
    let landSeconds = 0;
    let moved = 0;
    for (let t = start + 1000; t <= end; t += 1000) {
      const current = at(t);
      expect(Number.isInteger(current.giftsDelivered)).toBe(true);
      expect(current.giftsDelivered).toBeGreaterThanOrEqual(previous.giftsDelivered);
      if (previous.overLand && current.overLand && current.stopsVisited === previous.stopsVisited) {
        landSeconds++;
        if (current.giftsDelivered > previous.giftsDelivered) moved++;
      }
      previous = current;
    }
    expect(landSeconds).toBeGreaterThan(1000);
    expect(moved / landSeconds).toBeGreaterThan(0.9);
  });

  it('keeps the step-only counter when a route has no in-flight gifts', () => {
    const k = 40;
    expect(state(legAt(k, 0.5)).giftsDelivered).toBe(giftsUpTo(k - 1));
    expect(state(legAt(k, 0.5)).overLand).toBe(false);
  });
});

describe('getJourneyState with refreshments (specs/016)', () => {
  const fx = buildRefreshmentFixture();
  const withR = parseRoute(fx.route);
  const { refreshments: _r, ...plainFixture } = fx.route;
  const without = parseRoute(plainFixture);
  const YEAR = 2026;
  const [pit, drop] = refreshmentTimes(withR, YEAR) as [RefreshmentTime, RefreshmentTime];

  it('keeps every arrival time (SC-001)', () => {
    withR.stops.forEach((_, i) => {
      const t = arrivalUtc(withR, YEAR, i);
      const a = getJourneyState(withR, YEAR, t);
      const b = getJourneyState(without, YEAR, t);
      expect(a.stopsVisited).toBe(b.stopsVisited);
      expect(a.position).toEqual(b.position);
    });
  });

  it('parks at the stand through the pit stop, continuous at both ends', () => {
    const stand = standPoints(withR)[0]!;
    const before = getJourneyState(withR, YEAR, pit.startUtc - 1);
    const during = [0, 1, 90_000, 179_999].map((ms) =>
      getJourneyState(withR, YEAR, pit.startUtc + ms),
    );
    const after = getJourneyState(withR, YEAR, pit.endUtc + 1);
    for (const s of during) {
      expect(s.position.lat).toBeCloseTo(stand.lat, 9);
      expect(s.position.lon).toBeCloseTo(stand.lng, 9);
      expect(s.headingDeg).toBeCloseTo(stand.headingDeg, 6);
      expect(s.bankDeg).toBe(0);
      expect(s.phase).toBe('in-flight');
      expect(s.overLand).toBe(false);
      expect(s.refreshment.current?.index).toBe(0);
    }
    expect(before.position.lat).toBeCloseTo(stand.lat, 3);
    expect(before.position.lon).toBeCloseTo(stand.lng, 3);
    expect(after.position.lat).toBeCloseTo(stand.lat, 3);
    expect(after.position.lon).toBeCloseTo(stand.lng, 3);
  });

  it('flies faster around the pit stop', () => {
    const legStart = departFromStopUtc(withR, YEAR, fx.pitLeg - 1);
    const t = legStart + (pit.startUtc - legStart) / 2;
    const fast = getJourneyState(withR, YEAR, t).position;
    const slow = getJourneyState(without, YEAR, t).position;
    const stop = withR.stops[fx.pitLeg - 1]!;
    const dist = (p: { lat: number; lon: number }) =>
      Math.hypot(p.lat - stop.lat, p.lon - stop.lon);
    expect(dist(fast)).toBeGreaterThan(dist(slow));
  });

  it('drops no gifts while parked and all of them by the end (SC-005)', () => {
    const a = getJourneyState(withR, YEAR, pit.startUtc + 1000).giftsDelivered;
    const b = getJourneyState(withR, YEAR, pit.endUtc - 1000).giftsDelivered;
    expect(b).toBe(a);
    const end = getJourneyState(withR, YEAR, returnUtc(withR, YEAR));
    expect(end.giftsDelivered).toBe(withR.worldPopulation.count);
    const late = arrivalUtc(withR, YEAR, withR.stops.length - 1);
    expect(getJourneyState(withR, YEAR, late).giftsDelivered).toBeLessThanOrEqual(
      withR.worldPopulation.count,
    );
  });

  it('leaves the flight untouched by an air drop', () => {
    for (const ms of [0, 30_000, 60_000, 119_000]) {
      const t = drop.startUtc + ms;
      const a = getJourneyState(withR, YEAR, t);
      expect(a.position).toEqual(getJourneyState(without, YEAR, t).position);
      expect(a.refreshment.current?.kind).toBe('air-drop');
    }
  });

  it('carries the refreshment state in every phase', () => {
    expect(getJourneyState(withR, YEAR, departureUtc(withR, YEAR) - 1).refreshment.nextIndex).toBe(
      0,
    );
    expect(getJourneyState(withR, YEAR, returnUtc(withR, YEAR) + 1).refreshment.mugs).toBe(2);
  });
});

describe('getJourneyState flight readout (specs/017)', { timeout: 60_000 }, () => {
  const fx = buildRefreshmentFixture();
  const withR = parseRoute(fx.route);
  const YEAR = 2026;
  const rLegs = legGeometries(withR);
  const [pit, drop] = refreshmentTimes(withR, YEAR) as [RefreshmentTime, RefreshmentTime];
  const at = (t: number) => getJourneyState(withR, YEAR, t);
  /** Take-off and landing of leg k (k = stops.length is the flight home). */
  const legSpan = (k: number) => ({
    start: k === 0 ? departureUtc(withR, YEAR) : departFromStopUtc(withR, YEAR, k - 1),
    end: k < withR.stops.length ? arrivalUtc(withR, YEAR, k) : returnUtc(withR, YEAR),
  });

  it('is grounded before departure, at a stop and after return (SC-003)', () => {
    expect(state(departure - 1).flight).toEqual(GROUNDED);
    expect(state(arrivalUtc(route, Y, 2) + 5_000).flight).toEqual(GROUNDED);
    expect(state(finish + 1).flight).toEqual(GROUNDED);
  });

  it('cruises at the leg path length over its flying time (FR-004, SC-002)', () => {
    const k = fx.dropLeg;
    const { start, end } = legSpan(k);
    // Far from the ramps and from the air drop (which starts at a quarter of the leg).
    const t = start + (end - start) * 0.75;
    const cruise = rLegs[k]!.totalKm / ((end - start) / 3_600_000);
    expect(at(t).flight.speedKmh).toBeCloseTo(cruise, 6);
    expect(at(t).flight.speedKmh).toBeGreaterThan(0);
  });

  it('matches the speed the sleigh actually moves at on the map', () => {
    const k = fx.dropLeg;
    const { start, end } = legSpan(k);
    const t = start + (end - start) * 0.75;
    const a = at(t).position;
    const b = at(t + 1000).position;
    const movedKmh = greatCircleDistanceKm(a, b) * 3600;
    expect(at(t).flight.speedKmh / movedKmh).toBeCloseTo(1, 3);
  });

  it('cruises faster around a pit stop: the parked time is not flown', () => {
    const k = fx.pitLeg;
    const { start, end } = legSpan(k);
    const flownH = (end - start - 180_000) / 3_600_000;
    const t = start + (pit.startUtc - start) / 2;
    expect(at(t).flight.speedKmh).toBeCloseTo(rLegs[k]!.totalKm / flownH, 6);
  });

  it('is grounded while parked at the pit-stop stand (FR-003)', () => {
    for (const ms of [0, 1, 90_000, 179_999])
      expect(at(pit.startUtc + ms).flight).toEqual(GROUNDED);
  });

  it('dips during an air drop and recovers after it (FR-007)', () => {
    const k = fx.dropLeg;
    const { start, end } = legSpan(k);
    const cruise = rLegs[k]!.totalKm / ((end - start) / 3_600_000);
    const hold = at(drop.startUtc + 60_000).flight;
    expect(hold.speedKmh).toBeCloseTo(cruise * 0.6, 6);
    expect(hold.altitudeM).toBeGreaterThan(0);
    expect(hold.altitudeM).toBeLessThan(at(start + (end - start) * 0.75).flight.altitudeM);
  });

  it('changes by at most 20% of cruise per second on parts of 30 s or more (SC-004)', () => {
    for (let k = 0; k <= withR.stops.length; k++) {
      const { start, end } = legSpan(k);
      if (end - start < 30_000) continue;
      let prev = at(start).flight;
      let maxSpeed = 0;
      let maxAlt = 0;
      const samples = [];
      for (let t = start; t <= end; t += 1000) samples.push(at(t).flight);
      for (const f of samples) {
        maxSpeed = Math.max(maxSpeed, f.speedKmh);
        maxAlt = Math.max(maxAlt, f.altitudeM);
      }
      for (const f of samples) {
        expect(Math.abs(f.speedKmh - prev.speedKmh)).toBeLessThanOrEqual(0.2 * maxSpeed + 1e-9);
        expect(Math.abs(f.altitudeM - prev.altitudeM)).toBeLessThanOrEqual(0.2 * maxAlt + 1e-9);
        prev = f;
      }
    }
  });
});
