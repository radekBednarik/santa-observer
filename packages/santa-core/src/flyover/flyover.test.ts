import { describe, expect, it } from 'vitest';
import { createFlyoverIndex, flyoverText } from './flyover.ts';
import type { Area, AreaKind, PlaceData } from './places.ts';

type Ring = number[][];

const box = (w: number, s: number, e: number, n: number): Ring => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
];

function area(
  id: string,
  kind: AreaKind,
  name: string,
  rings: Ring[],
  extra: Partial<Area> = {},
): Area {
  const xs = rings[0]?.map((p) => p[0] ?? 0) ?? [];
  const ys = rings[0]?.map((p) => p[1] ?? 0) ?? [];
  const bbox: [number, number, number, number] = [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ];
  const areaKm2 = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) * 12_000;
  return { id, kind, name, areaKm2, bbox, polygons: [rings], ...extra };
}

/*
 * A toy world:
 * - "West Ocean" covers lon -60..-1, "East Ocean" lon 41..120 (both with label points),
 *   "North Sea" (a sea) sits inside East Ocean at 50..60 / 10..20.
 * - "Alpha" (Europe) is land at 0..20 / 0..20 with a hole at 14..16 (covered by nothing);
 *   "Alpha Lake" at 17..19 / 2..4, "Big Desert" region 2..10 inside Alpha, with "Tiny Range"
 *   4..6 inside the desert.
 * - "Beta" at 20..30 / 0..20 has no continent.
 * - "Frozen" continent at 0..40 / -60..-40 with no country.
 * - "Gamma" island at 170..180 / -20..-10 and "Delta" at -180..-170 / -20..-10 across the date
 *   line.
 * - "Polar Ocean" covers lat 80..90 everywhere.
 */
const data: PlaceData = {
  version: 1,
  areas: [
    area('ocean:west', 'ocean', 'West Ocean', [box(-60, -30, -1, 30)], { label: [-30, 0] }),
    area('ocean:east', 'ocean', 'East Ocean', [box(41, -30, 120, 30)], { label: [80, 0] }),
    area('ocean:polar', 'ocean', 'Polar Ocean', [box(-180, 80, 180, 90)], { label: [0, 85] }),
    area('marine:north-sea', 'sea', 'North Sea', [box(50, 10, 60, 20)], { label: [55, 15] }),
    area('country:alpha', 'country', 'Alpha', [box(0, 0, 20, 20), box(14, 14, 16, 16)], {
      continent: 'Europe',
    }),
    area('country:beta', 'country', 'Beta', [box(20, 0, 30, 20)]),
    area('country:gamma', 'country', 'Gamma', [box(170, -20, 180, -10)], { continent: 'Oceania' }),
    area('country:delta', 'country', 'Delta', [box(-180, -20, -170, -10)], {
      continent: 'Oceania',
    }),
    area('lake:alpha', 'lake', 'Alpha Lake', [box(17, 2, 19, 4)], { label: [18, 3] }),
    area('region:desert', 'region', 'Big Desert', [box(2, 2, 10, 10)], { label: [6, 6] }),
    area('region:range', 'region', 'Tiny Range', [box(4, 4, 6, 6)], { label: [5, 5] }),
    area('continent:frozen', 'continent', 'Frozen', [box(0, -60, 40, -40)], { label: [20, -50] }),
  ],
  rivers: [],
  landmarks: [],
};

const index = createFlyoverIndex(data);
const at = (lon: number, lat: number) => flyoverText(index, { lon, lat });

describe('flyoverText', () => {
  it('names the country and its continent over plain land', () => {
    expect(at(12, 15)).toBe('Alpha · Europe');
  });

  it('names the smallest natural region and the country', () => {
    expect(at(8, 8)).toBe('Big Desert · Alpha');
    expect(at(5, 5)).toBe('Tiny Range · Alpha');
  });

  it('names a lake and the country around it', () => {
    expect(at(18, 3)).toBe('Alpha Lake · Alpha');
  });

  it('names a lake alone when no country contains it', () => {
    const lonely = createFlyoverIndex({
      ...data,
      areas: [area('lake:x', 'lake', 'Lonely Lake', [box(100, 50, 102, 52)])],
    });
    expect(flyoverText(lonely, { lon: 101, lat: 51 })).toBe('Lonely Lake');
  });

  it('names the ocean over open water', () => {
    expect(at(-30, 10)).toBe('West Ocean');
  });

  it('names the sea rather than the ocean around it', () => {
    expect(at(55, 15)).toBe('North Sea');
    expect(at(45, 15)).toBe('East Ocean');
  });

  it('uses the nearest ocean for a country with no continent', () => {
    // (29, 10) is 12° from East Ocean's edge (lon 41) and 30° from West Ocean's (lon -1).
    expect(at(29, 10)).toBe('Beta · East Ocean');
  });

  it('names a country that is also its continent once', () => {
    const polar = createFlyoverIndex({
      ...data,
      areas: [
        area('country:ice', 'country', 'Iceshelf', [box(0, -80, 10, -70)], {
          continent: 'Iceshelf',
        }),
      ],
    });
    expect(flyoverText(polar, { lon: 5, lat: -75 })).toBe('Iceshelf');
  });

  it('names the continent over land in no country', () => {
    expect(at(20, -50)).toBe('Frozen');
  });

  it('falls back to the nearest ocean when nothing matches', () => {
    expect(at(-100, 0)).toBe('West Ocean');
    expect(at(150, 0)).toBe('East Ocean');
  });

  it('falls back to the nearest sea or ocean edge, not the nearest label (a strait)', () => {
    // A narrow strait between two seas, far from any ocean label: the nearest water is named.
    const strait = createFlyoverIndex({
      ...data,
      areas: [
        area('ocean:far', 'ocean', 'Far Ocean', [box(-60, -30, -40, 30)], { label: [-50, 0] }),
        area('marine:inner', 'sea', 'Inner Sea', [box(20, 30, 28.9, 40)], { label: [24, 35] }),
        area('marine:outer', 'sea', 'Outer Sea', [box(29.1, 41, 40, 46)], { label: [35, 43] }),
      ],
    });
    expect(flyoverText(strait, { lon: 29, lat: 41 })).toBe('Outer Sea');
    expect(flyoverText(strait, { lon: 29, lat: 39 })).toBe('Inner Sea');
  });

  it('measures the nearest edge across the date line', () => {
    const across = createFlyoverIndex({
      ...data,
      areas: [
        area('ocean:east', 'ocean', 'Dateline Ocean', [box(-180, -10, -170, 10)], {
          label: [-175, 0],
        }),
        area('ocean:west', 'ocean', 'Prime Ocean', [box(0, -10, 10, 10)], { label: [5, 0] }),
      ],
    });
    expect(flyoverText(across, { lon: 178, lat: 0 })).toBe('Dateline Ocean');
  });

  it('prefers the country over a sea outline that overlaps the coast', () => {
    const coast = createFlyoverIndex({
      ...data,
      areas: [
        area('country:shore', 'country', 'Shore', [box(0, 0, 10, 10)], { continent: 'Europe' }),
        area('marine:bay', 'sea', 'Bay', [box(9, 0, 20, 10)], { label: [15, 5] }),
      ],
    });
    expect(flyoverText(coast, { lon: 9.5, lat: 5 })).toBe('Shore · Europe');
    expect(flyoverText(coast, { lon: 12, lat: 5 })).toBe('Bay');
  });

  it('respects polygon holes', () => {
    // The hole 14..16 is not Alpha; nothing else covers it, so the nearest ocean answers.
    expect(at(15, 15)).toBe('West Ocean');
  });

  it('works on both sides of the date line', () => {
    expect(at(179.9, -15)).toBe('Gamma · Oceania');
    expect(at(-179.9, -15)).toBe('Delta · Oceania');
    expect(at(180, -15)).toBe('Gamma · Oceania');
  });

  it('works at the poles', () => {
    expect(at(0, 90)).toBe('Polar Ocean');
    expect(at(-120, 89.99)).toBe('Polar Ocean');
  });

  it('normalises wrapped longitudes', () => {
    expect(at(372, 15)).toBe('Alpha · Europe');
    expect(at(-348, 15)).toBe('Alpha · Europe');
  });
});
