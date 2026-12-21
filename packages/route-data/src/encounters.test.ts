// The committed encounters (specs/024 SC-001, SC-002).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  bringerRoute,
  ENCOUNTER_KINDS,
  encounterTimes,
  parseRoute,
  type Route,
} from '@santa/core';

const raw = JSON.parse(
  readFileSync(new URL('../data/route.json', import.meta.url), 'utf8'),
) as Route;
const route = parseRoute(raw);
const { encounters: _e, ...plainRaw } = raw;
const plain = parseRoute(plainRaw);

describe('committed encounters', () => {
  it('has 11 to 14, every kind, in route version 2026.4', () => {
    const list = route.encounters ?? [];
    expect(route.routeVersion).toBe('2026.4');
    expect(list.length).toBeGreaterThanOrEqual(11);
    expect(list.length).toBeLessThanOrEqual(14);
    expect(new Set(list.map((e) => e.kind))).toEqual(new Set(ENCOUNTER_KINDS));
  });

  it('leaves every arrival where it was, for both gift-bringers (SC-002)', () => {
    for (const bringer of ['santa', 'jezisek'] as const) {
      const a = bringerRoute(route, bringer);
      const b = bringerRoute(plain, bringer);
      for (let i = 0; i < route.stops.length; i++) {
        expect(arrivalUtc(a, 2026, i)).toBe(arrivalUtc(b, 2026, i));
      }
    }
  });

  it('gives Ježíšek the same encounters six hours earlier', () => {
    const santa = encounterTimes(route, 2026);
    const his = encounterTimes(bringerRoute(route, 'jezisek'), 2026);
    expect(his.map((t) => t.kind)).toEqual(santa.map((t) => t.kind));
    expect((santa[0]?.startUtc ?? 0) - (his[0]?.startUtc ?? 0)).toBe(6 * 3600_000);
  });
});
