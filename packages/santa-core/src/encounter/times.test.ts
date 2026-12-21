import { describe, expect, it } from 'vitest';
import { parseRoute } from '../route/parse.ts';
import { arrivalUtc, departFromStopUtc } from '../route/times.ts';
import { bringerRoute } from '../bringer/bringer.ts';
import { getJourneyState } from '../journey/state.ts';
import { buildEncounterFixture } from '../test-utils/route-fixture.ts';
import { encounterPoint, encounterTimes } from './times.ts';

const fx = buildEncounterFixture();
const route = parseRoute(fx.route);
const YEAR = 2026;

describe('encounterTimes', () => {
  it('starts at its share of the leg flight and lasts 120 s, act from 30 s to 90 s', () => {
    const [first] = encounterTimes(route, YEAR);
    const leg = fx.encounterLegs[0] as number;
    const legStart = departFromStopUtc(route, YEAR, leg - 1);
    const flight = arrivalUtc(route, YEAR, leg) - legStart;
    expect(first?.kind).toBe('jets');
    expect(first?.startUtc).toBeCloseTo(legStart + 0.3 * flight);
    expect(first?.endUtc).toBeCloseTo((first?.startUtc ?? 0) + 120_000);
    expect(first?.actStartUtc).toBeCloseTo((first?.startUtc ?? 0) + 30_000);
    expect(first?.actEndUtc).toBeCloseTo((first?.startUtc ?? 0) + 90_000);
  });

  it('is memoised and empty without encounters', () => {
    expect(encounterTimes(route, YEAR)).toBe(encounterTimes(route, YEAR));
    const { encounters: _e, ...plain } = fx.route;
    expect(encounterTimes(parseRoute(plain), YEAR)).toEqual([]);
  });

  it('runs six hours earlier for Ježíšek', () => {
    const jezisek = bringerRoute(route, 'jezisek');
    const santa = encounterTimes(route, YEAR)[2];
    const his = encounterTimes(jezisek, YEAR)[2];
    expect((santa?.startUtc ?? 0) - (his?.startUtc ?? 0)).toBe(6 * 3600_000);
  });
});

describe('encounterPoint', () => {
  it('is where the gift-bringer is at the middle of the encounter', () => {
    const [first] = encounterTimes(route, YEAR);
    const mid = ((first?.startUtc ?? 0) + (first?.endUtc ?? 0)) / 2;
    const state = getJourneyState(route, YEAR, mid);
    const point = encounterPoint(route, 0);
    expect(point?.lat).toBeCloseTo(state.position.lat, 6);
    expect(point?.lng).toBeCloseTo(state.position.lon, 6);
  });

  it('is null for an unknown index', () => {
    expect(encounterPoint(route, 99)).toBeNull();
  });
});
