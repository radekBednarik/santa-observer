import { describe, expect, it } from 'vitest';
import {
  getJourneyState,
  parseRoute,
  refreshmentTimes,
  standPoints,
  type JourneyState,
} from '@santa/core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addRefreshmentLayers,
  helper2DPose,
  overlayCollection,
  REFRESHMENT_HELPER_LAYER,
  REFRESHMENT_STANDS_LAYER,
  standsCollection,
  standsKey,
} from './refreshmentLayers.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const times = refreshmentTimes(route, Y);
const pitIndex = route.refreshments!.findIndex((r) => r.kind === 'pit-stop');
const dropIndex = route.refreshments!.findIndex((r) => r.kind === 'air-drop');
const at = (t: number): JourneyState => getJourneyState(route, Y, t);

describe('stands collection (specs/016 FR-010)', () => {
  it('has one feature per pit stop at its stand, named by gift-bringer', () => {
    const fc = standsCollection(route, 'santa', times[0]!.startUtc);
    const stands = standPoints(route);
    expect(fc.features).toHaveLength(stands.length);
    expect(fc.features[0]!.geometry.coordinates).toEqual([stands[0]!.lng, stands[0]!.lat]);
    expect(fc.features[0]!.properties.name).toBe(
      route.refreshments![stands[0]!.index]!.names!.santa,
    );
    expect(standsCollection(route, 'jezisek', 0).features[0]!.properties.icon).toBe('stand-cocoa');
  });

  it('marks stands used once the pit stop has ended', () => {
    const t = times[pitIndex]!;
    const icon = (now: number) =>
      standsCollection(route, 'santa', now).features.find((f) => f.properties.index === pitIndex)!
        .properties.icon;
    expect(icon(t.endUtc - 1)).toBe('stand-eggnog');
    expect(icon(t.endUtc)).toBe('stand-eggnog-used');
    expect(standsKey(route, 'santa', t.endUtc - 1)).not.toBe(standsKey(route, 'santa', t.endUtc));
  });
});

describe('helper2DPose (specs/016 FR-016)', () => {
  const t = times[dropIndex]!;
  const pose = (s: number) => helper2DPose(at(t.startUtc + s * 1000).refreshment.current);

  it('is null outside an air drop and during a pit stop', () => {
    expect(helper2DPose(null)).toBeNull();
    expect(helper2DPose(at(times[pitIndex]!.startUtc + 50_000).refreshment.current)).toBeNull();
  });

  it('flies in, hangs the rope while the basket is down, flies away', () => {
    expect(pose(0)!.rope).toBe(false);
    expect(pose(0)!.opacity).toBeLessThan(0.2);
    expect(pose(30)!.rope).toBe(true);
    expect(pose(60)!).toMatchObject({ rope: true, offset: [0, 0], opacity: 1 });
    expect(pose(85)!.rope).toBe(true);
    expect(pose(100)!.rope).toBe(false);
    expect(Math.hypot(...pose(119.9)!.offset)).toBeGreaterThan(40);
  });
});

describe('overlay collection', () => {
  it('holds the helper during an air drop and the badge while drinking', () => {
    const t = times[dropIndex]!;
    const kinds = (s: number) =>
      overlayCollection(at(t.startUtc + s * 1000), 'santa', 'mercator').features.map(
        (f) => f.properties.kind,
      );
    expect(kinds(10)).toEqual(['helper']);
    expect(kinds(60).sort()).toEqual(['badge', 'helper']);
    expect(overlayCollection(at(t.endUtc + 5000), 'santa', 'mercator').features).toEqual([]);
    const pit = times[pitIndex]!;
    expect(
      overlayCollection(at(pit.startUtc + 60_000), 'jezisek', 'mercator').features.map(
        (f) => f.properties,
      ),
    ).toEqual([{ kind: 'badge', icon: 'stand-cocoa', offset: [0, 0], opacity: 1 }]);
  });
});

describe('addRefreshmentLayers', () => {
  it('adds the sources and layers once', () => {
    const sources = new Map<string, unknown>();
    const layers = new Map<string, unknown>();
    const map = {
      getSource: (id: string) => sources.get(id),
      addSource: (id: string, s: unknown) => sources.set(id, s),
      getLayer: (id: string) => layers.get(id),
      addLayer: (l: { id: string }) => layers.set(l.id, l),
    };
    addRefreshmentLayers(map);
    addRefreshmentLayers(map);
    expect([...layers.keys()]).toContain(REFRESHMENT_STANDS_LAYER);
    expect([...layers.keys()]).toContain(REFRESHMENT_HELPER_LAYER);
  });
});
