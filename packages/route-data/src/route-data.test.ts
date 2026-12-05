import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  greatCircleDistanceKm,
  parseRoute,
  returnUtc,
} from '@santa/core';

// Read at runtime so a missing file fails the tests, not the type checker.
const readJson = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

describe('committed route.json', () => {
  const route = parseRoute(readJson('route.json'));
  const meta = readJson('route-meta.json') as { sourceCapitalIds?: unknown };
  const sourceCapitalIds = Array.isArray(meta.sourceCapitalIds)
    ? meta.sourceCapitalIds.filter((id): id is string => typeof id === 'string')
    : [];

  it('has 200 to 400 stops', () => {
    expect(route.stops.length).toBeGreaterThanOrEqual(200);
    expect(route.stops.length).toBeLessThanOrEqual(400);
  });

  it('arrives within 59 minutes of local midnight everywhere (SC-008)', () => {
    for (const stop of route.stops) expect(stop.arrivalOffsetSeconds).toBeLessThanOrEqual(3540);
  });

  it('has strictly increasing absolute arrivals', () => {
    for (let i = 1; i < route.stops.length; i++) {
      expect(arrivalUtc(route, 2026, i)).toBeGreaterThan(arrivalUtc(route, 2026, i - 1));
    }
  });

  it('starts at UTC+14 and reaches UTC-11', () => {
    expect(route.departureLocalMidnightOffsetMinutes).toBe(840);
    expect(route.stops[0]?.utcOffsetMinutes).toBe(840);
    expect(route.stops.some((s) => s.utcOffsetMinutes === -660)).toBe(true);
  });

  // route-meta.json is written by the generator, so this guards against capitals being dropped
  // after selection; the floor is the independent check (GeoNames has ~240 PPLC capitals).
  it('includes every country capital selected from the source data', () => {
    expect(Array.isArray(meta.sourceCapitalIds)).toBe(true);
    expect(sourceCapitalIds).toHaveLength((meta.sourceCapitalIds as unknown[]).length);
    expect(sourceCapitalIds.length).toBeGreaterThanOrEqual(190);
    const ids = new Set(route.stops.map((s) => s.id));
    const missing = sourceCapitalIds.filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
  });

  it('credits GeoNames under CC BY 4.0', () => {
    expect(route.attribution).toMatch(/GeoNames/);
    expect(route.attribution).toMatch(/CC BY 4\.0/);
  });

  it('lasts under 28 hours, so a 600x preview stays under 3 minutes (SC-009)', () => {
    const span = returnUtc(route, 2026) - departureUtc(route, 2026);
    expect(span).toBeLessThan(28 * 3_600_000);
    expect(span / 600).toBeLessThan(3 * 60_000);
  });

  it('never needs more than 50 km/s on any leg (engine continuity guarantee)', () => {
    let from: { lat: number; lon: number } = route.home;
    let leaves = departureUtc(route, 2026);
    route.stops.forEach((stop, i) => {
      const arrives = arrivalUtc(route, 2026, i);
      expect(greatCircleDistanceKm(from, stop) / ((arrives - leaves) / 1000)).toBeLessThan(50);
      from = stop;
      leaves = departFromStopUtc(route, 2026, i);
    });
    const home = (returnUtc(route, 2026) - leaves) / 1000;
    expect(greatCircleDistanceKm(from, route.home) / home).toBeLessThan(50);
  });
});
