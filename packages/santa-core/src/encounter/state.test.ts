import { describe, expect, it } from 'vitest';
import { parseRoute } from '../route/parse.ts';
import { departureUtc, returnUtc } from '../route/times.ts';
import { buildEncounterFixture } from '../test-utils/route-fixture.ts';
import { encounterState, NO_ENCOUNTER } from './state.ts';
import { encounterTimes } from './times.ts';

const route = parseRoute(buildEncounterFixture().route);
const YEAR = 2026;
const times = encounterTimes(route, YEAR);
const at = (i: number) => times[i] as (typeof times)[number];

describe('encounterState', () => {
  it('before take-off: none current, the first next, none counted', () => {
    const s = encounterState(route, YEAR, departureUtc(route, YEAR) - 1000);
    expect(s).toEqual({ current: null, nextIndex: 0, nextStartUtc: at(0).startUtc, count: 0 });
  });

  it('inside an encounter: current with phase, counted, the next one after it', () => {
    const s = encounterState(route, YEAR, at(1).startUtc + 45_000);
    expect(s.current).toMatchObject({ index: 1, kind: 'ufo', phase: 'act', phaseProgress: 0.25 });
    expect(s.count).toBe(2);
    expect(s.nextIndex).toBe(2);
  });

  it('counts from the start instant and ends at the end instant', () => {
    expect(encounterState(route, YEAR, at(0).startUtc).count).toBe(1);
    expect(encounterState(route, YEAR, at(0).endUtc).current).toBeNull();
  });

  it('after the journey: all counted, nothing next', () => {
    const s = encounterState(route, YEAR, returnUtc(route, YEAR) + 1000);
    expect(s).toEqual({ current: null, nextIndex: null, nextStartUtc: null, count: 7 });
  });

  it('is NO_ENCOUNTER without encounters', () => {
    const { encounters: _e, ...plain } = buildEncounterFixture().route;
    expect(encounterState(parseRoute(plain), YEAR, 0)).toBe(NO_ENCOUNTER);
  });
});
