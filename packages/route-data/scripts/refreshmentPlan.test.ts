import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { durationOf, parseRoute, type Route } from '@santa/core';
import {
  candidates,
  MIN_PIT_LEG_S,
  MIN_SPACING_S,
  planRefreshments,
  toRefreshments,
} from './refreshmentPlan.ts';

// The committed route without its refreshments: the planner's real input.
const raw = JSON.parse(
  readFileSync(new URL('../data/route.json', import.meta.url), 'utf8'),
) as Route;
const { refreshments: _ignored, ...plain } = raw;
const route = parseRoute(plain);

describe('refreshment candidates', () => {
  const all = candidates(route);
  it('stay between delivery stops', () => {
    for (const c of all) {
      expect(c.leg).toBeGreaterThanOrEqual(1);
      expect(c.leg).toBeLessThanOrEqual(route.stops.length - 1);
    }
  });

  it('put pit stops on land and air drops over water', () => {
    for (const c of all) {
      const spans = route.landSpans[c.leg] ?? [];
      if (c.kind === 'pit-stop') {
        expect(spans.some(([a, b]) => c.at >= a && c.at <= b)).toBe(true);
      } else {
        expect(spans.some(([a, b]) => a < c.at + 0.0001 && b > c.at)).toBe(false);
      }
    }
    expect(MIN_PIT_LEG_S).toBe(2 * durationOf('pit-stop'));
  });
});

describe('planRefreshments', () => {
  const picks = planRefreshments(route);

  it('picks 10 to 12, both kinds, in leg order, at least an hour apart', () => {
    expect(picks.length).toBeGreaterThanOrEqual(10);
    expect(picks.length).toBeLessThanOrEqual(12);
    expect(new Set(picks.map((p) => p.kind))).toEqual(new Set(['pit-stop', 'air-drop']));
    for (let i = 1; i < picks.length; i++) {
      expect(picks[i]!.leg).toBeGreaterThan(picks[i - 1]!.leg);
      expect(picks[i]!.startS - picks[i - 1]!.startS).toBeGreaterThanOrEqual(MIN_SPACING_S);
    }
  });

  it('is deterministic', () => {
    expect(planRefreshments(route)).toEqual(picks);
  });

  it('becomes valid route data', () => {
    const refreshments = toRefreshments(
      route,
      picks,
      () => ({ lng: 0, lat: 0 }),
      () => ({ country: 'Testland', countryCode: 'ZZ' }),
    );
    expect(() => parseRoute({ ...plain, refreshments })).not.toThrow();
  });
});
