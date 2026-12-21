// The committed refreshments (specs/016 SC-001, SC-002).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  bringerRoute,
  getJourneyState,
  parseRoute,
  refreshmentTimes,
  type Route,
} from '@santa/core';

const raw = JSON.parse(
  readFileSync(new URL('../data/route.json', import.meta.url), 'utf8'),
) as Route;
const route = parseRoute(raw);
const { refreshments: _r, ...plainRaw } = raw;
const plain = parseRoute(plainRaw);
const YEAR = 2026;

describe('committed refreshments', () => {
  it('has 10 to 12 of both kinds from route version 2026.3 on', () => {
    const list = route.refreshments ?? [];
    expect(Number(route.routeVersion.split('.')[1])).toBeGreaterThanOrEqual(3);
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(list.length).toBeLessThanOrEqual(12);
    expect(new Set(list.map((r) => r.kind))).toEqual(new Set(['pit-stop', 'air-drop']));
  });

  it('starts them 1 to 3.5 hours apart (SC-002)', () => {
    const times = refreshmentTimes(route, YEAR);
    for (let i = 1; i < times.length; i++) {
      const gapH = (times[i]!.startUtc - times[i - 1]!.startUtc) / 3_600_000;
      expect(gapH).toBeGreaterThanOrEqual(1);
      expect(gapH).toBeLessThanOrEqual(3.5);
    }
  });

  it('keeps every arrival for both gift-bringers (SC-001)', () => {
    for (const bringer of ['santa', 'jezisek'] as const) {
      const a = bringerRoute(route, bringer);
      const b = bringerRoute(plain, bringer);
      for (let i = 0; i < a.stops.length; i++) {
        const t = arrivalUtc(a, YEAR, i);
        expect(t).toBe(arrivalUtc(b, YEAR, i));
        expect(getJourneyState(a, YEAR, t).position).toEqual(getJourneyState(b, YEAR, t).position);
      }
    }
  });
});
