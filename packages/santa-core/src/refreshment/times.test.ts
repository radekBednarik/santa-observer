import { describe, expect, it } from 'vitest';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc } from '../route/times.ts';
import { bringerRoute } from '../bringer/bringer.ts';
import { legGeometries, sampleLeg } from '../journey/leg.ts';
import { buildRefreshmentFixture } from '../test-utils/route-fixture.ts';
import { airDropOnLeg, pitStopOnLeg, refreshmentTimes, standPoints } from './times.ts';

const fx = buildRefreshmentFixture();
const route = parseRoute(fx.route);
const YEAR = 2026;

describe('refreshmentTimes', () => {
  it('starts a pit stop at its share of the shortened flight', () => {
    const [pit] = refreshmentTimes(route, YEAR);
    const legStart = departFromStopUtc(route, YEAR, fx.pitLeg - 1);
    const flight = arrivalUtc(route, YEAR, fx.pitLeg) - legStart;
    expect(pit?.kind).toBe('pit-stop');
    expect(pit?.startUtc).toBeCloseTo(legStart + 0.5 * (flight - 180_000));
    expect(pit?.endUtc).toBeCloseTo((pit?.startUtc ?? 0) + 180_000);
    expect(pit?.drinkStartUtc).toBeCloseTo((pit?.startUtc ?? 0) + 20_000);
    expect(pit?.drinkEndUtc).toBeCloseTo((pit?.startUtc ?? 0) + 160_000);
  });

  it('starts an air drop at its share of the unchanged flight', () => {
    const drop = refreshmentTimes(route, YEAR)[1];
    const legStart = departFromStopUtc(route, YEAR, fx.dropLeg - 1);
    const flight = arrivalUtc(route, YEAR, fx.dropLeg) - legStart;
    expect(drop?.startUtc).toBeCloseTo(legStart + 0.25 * flight);
    expect(drop?.endUtc).toBeCloseTo((drop?.startUtc ?? 0) + 120_000);
    expect(drop?.drinkStartUtc).toBeCloseTo((drop?.startUtc ?? 0) + 40_000);
  });

  it('is memoised and empty without refreshments', () => {
    expect(refreshmentTimes(route, YEAR)).toBe(refreshmentTimes(route, YEAR));
    const { refreshments: _r, ...plain } = fx.route;
    expect(refreshmentTimes(parseRoute(plain), YEAR)).toEqual([]);
  });

  it('runs six hours earlier for Ježíšek', () => {
    const santa = refreshmentTimes(route, YEAR);
    const jezisek = refreshmentTimes(bringerRoute(route, 'jezisek'), YEAR);
    expect(jezisek.map((t) => santa[t.index]!.startUtc - t.startUtc)).toEqual([
      6 * 3_600_000,
      6 * 3_600_000,
    ]);
  });
});

describe('standPoints', () => {
  it('puts each stand on its leg path with the path heading', () => {
    const stands = standPoints(route);
    expect(stands).toHaveLength(1);
    const leg = legGeometries(route)[fx.pitLeg]!;
    const sample = sampleLeg(leg, 0.5 * leg.totalKm);
    expect(stands[0]).toEqual({
      index: 0,
      lng: sample.position.lon,
      lat: sample.position.lat,
      headingDeg: sample.headingDeg,
    });
  });
});

describe('refreshments by leg', () => {
  const fx = buildRefreshmentFixture();
  const route = parseRoute(fx.route);

  it('finds the pit stop and the air drop of their legs, and nothing elsewhere', () => {
    expect(pitStopOnLeg(route, fx.pitLeg)?.kind).toBe('pit-stop');
    expect(airDropOnLeg(route, fx.dropLeg)?.kind).toBe('air-drop');
    expect(airDropOnLeg(route, fx.pitLeg)).toBeUndefined();
    expect(pitStopOnLeg(route, fx.dropLeg)).toBeUndefined();
    expect(airDropOnLeg(route, 0)).toBeUndefined();
  });
});
