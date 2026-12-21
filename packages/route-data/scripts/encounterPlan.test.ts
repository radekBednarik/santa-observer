import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  departureUtc,
  ENCOUNTER_KINDS,
  ENCOUNTER_SECONDS,
  parsePlaces,
  parseRoute,
  refreshmentTimes,
  type Route,
} from '@santa/core';
import {
  encounterCandidates,
  LAND_KINDS,
  MAX_GAP_S,
  MIN_SPACING_S,
  mulberry32,
  planEncounters,
  REFRESHMENT_CLEARANCE_S,
  toEncounters,
} from './encounterPlan.ts';
import { desertChecker, withEncounters } from './encounters.ts';

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
// The committed route without its encounters: the planner's real input.
const { encounters: _ignored, ...plain } = read('route.json') as Route;
const route = parseRoute(plain);
const places = parsePlaces(read('places.json'));
const desertAt = desertChecker(places, route);
const departure = departureUtc(route, 2026);

describe('encounter candidates', () => {
  const all = encounterCandidates(route, desertAt);

  it('fit inside one flight between delivery stops', () => {
    for (const c of all) {
      expect(c.leg).toBeGreaterThanOrEqual(1);
      expect(c.leg).toBeLessThanOrEqual(route.stops.length - 1);
      expect(c.at).toBeGreaterThan(0);
      expect(c.at).toBeLessThan(1);
    }
  });

  it('keep ten minutes from every refreshment', () => {
    const windows = refreshmentTimes(route, 2026).map((t) => [
      (t.startUtc - departure) / 1000,
      (t.endUtc - departure) / 1000,
    ]);
    for (const c of all) {
      for (const [from, to] of windows) {
        const clear =
          c.startS + ENCOUNTER_SECONDS + REFRESHMENT_CLEARANCE_S <= (from as number) ||
          c.startS - REFRESHMENT_CLEARANCE_S >= (to as number);
        expect(clear).toBe(true);
      }
    }
  });

  it('find deserts on the way', () => {
    expect(all.some((c) => c.desert)).toBe(true);
  });
});

describe('planEncounters', () => {
  const picks = planEncounters(route, desertAt);

  it('places 11 to 14, every kind at least once', () => {
    expect(picks.length).toBeGreaterThanOrEqual(11);
    expect(picks.length).toBeLessThanOrEqual(14);
    expect(new Set(picks.map((p) => p.kind))).toEqual(new Set(ENCOUNTER_KINDS));
  });

  it('spaces them one to two and a half hours apart, never the same kind twice in a row', () => {
    expect(picks[0]?.startS).toBeLessThanOrEqual(MAX_GAP_S);
    for (let i = 1; i < picks.length; i++) {
      const gap = (picks[i]?.startS ?? 0) - (picks[i - 1]?.startS ?? 0);
      expect(gap).toBeGreaterThanOrEqual(MIN_SPACING_S);
      expect(gap).toBeLessThanOrEqual(MAX_GAP_S);
      expect(picks[i]?.kind).not.toBe(picks[i - 1]?.kind);
    }
  });

  it('does not follow a fixed order', () => {
    const kinds = picks.map((p) => p.kind);
    expect(kinds.slice(0, 7)).not.toEqual([...ENCOUNTER_KINDS]);
  });

  it('flies stork, geese and jets over land, and a UFO over a desert', () => {
    for (const p of picks) if (LAND_KINDS.has(p.kind)) expect(p.land).toBe(true);
    expect(picks.some((p) => p.kind === 'ufo' && p.desert)).toBe(true);
  });

  it('is deterministic', () => {
    expect(planEncounters(route, desertAt)).toEqual(picks);
  });

  it('numbers captions per kind', () => {
    const list = toEncounters(picks, () => 'x');
    const jets = list.filter((e) => e.kind === 'jets').map((e) => e.caption);
    expect(jets).toEqual(jets.map((_, i) => i));
  });
});

describe('withEncounters', () => {
  it('is what route.json holds', () => {
    const committed = parseRoute(read('route.json'));
    expect(withEncounters(route, places).encounters).toEqual(committed.encounters);
  });
});

describe('mulberry32', () => {
  it('repeats for a seed and stays in [0, 1)', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
