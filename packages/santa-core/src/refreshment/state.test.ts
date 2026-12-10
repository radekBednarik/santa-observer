import { describe, expect, it } from 'vitest';
import { parseRoute } from '../route/parse.ts';
import { departureUtc, returnUtc } from '../route/times.ts';
import { buildRefreshmentFixture, buildRouteFixture } from '../test-utils/route-fixture.ts';
import { refreshmentTimes } from './times.ts';
import { refreshmentState } from './state.ts';

const route = parseRoute(buildRefreshmentFixture().route);
const YEAR = 2026;
const [pit, drop] = refreshmentTimes(route, YEAR) as [
  ReturnType<typeof refreshmentTimes>[number],
  ReturnType<typeof refreshmentTimes>[number],
];

describe('refreshmentState', () => {
  it('lists the first refreshment before departure', () => {
    expect(refreshmentState(route, YEAR, departureUtc(route, YEAR) - 1000)).toEqual({
      current: null,
      nextIndex: 0,
      nextStartUtc: pit.startUtc,
      mugs: 0,
    });
  });

  it('reports each pit-stop phase', () => {
    const at = (s: number) => refreshmentState(route, YEAR, pit.startUtc + s * 1000);
    expect(at(0).current).toMatchObject({ index: 0, kind: 'pit-stop', phase: 'landing' });
    expect(at(10).current?.phaseProgress).toBeCloseTo(0.5);
    expect(at(20).current?.phase).toBe('drinking');
    expect(at(165).current?.phase).toBe('take-off');
    expect(at(180).current).toBeNull();
    expect(at(10)).toMatchObject({ nextIndex: 1, nextStartUtc: drop.startUtc, mugs: 0 });
  });

  it('reports each air-drop phase', () => {
    const phase = (s: number) =>
      refreshmentState(route, YEAR, drop.startUtc + s * 1000).current?.phase;
    expect([0, 30, 50, 85, 100].map(phase)).toEqual([
      'fly-in',
      'lower',
      'drinking',
      'raise',
      'fly-away',
    ]);
  });

  it('counts a mug when its drinking ends, never less later', () => {
    expect(refreshmentState(route, YEAR, pit.drinkEndUtc - 1).mugs).toBe(0);
    expect(refreshmentState(route, YEAR, pit.drinkEndUtc).mugs).toBe(1);
    expect(refreshmentState(route, YEAR, drop.drinkEndUtc).mugs).toBe(2);
    let last = 0;
    for (let t = departureUtc(route, YEAR); t < returnUtc(route, YEAR); t += 997_000) {
      const { mugs } = refreshmentState(route, YEAR, t);
      expect(mugs).toBeGreaterThanOrEqual(last);
      last = mugs;
    }
  });

  it('has nothing next after the last one and all mugs after return', () => {
    expect(refreshmentState(route, YEAR, drop.endUtc)).toMatchObject({
      current: null,
      nextIndex: null,
      nextStartUtc: null,
    });
    expect(refreshmentState(route, YEAR, returnUtc(route, YEAR) + 1).mugs).toBe(2);
  });

  it('is empty for a route without refreshments', () => {
    const plain = parseRoute(buildRouteFixture());
    expect(refreshmentState(plain, YEAR, departureUtc(plain, YEAR) + 3_600_000)).toEqual({
      current: null,
      nextIndex: null,
      nextStartUtc: null,
      mugs: 0,
    });
  });
});
