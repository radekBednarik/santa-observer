import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ENCOUNTER_KINDS,
  encounterTimes,
  getJourneyState,
  parseRoute,
  type JourneyState,
} from '@santa/core';
import {
  addEncounterLayers,
  ENCOUNTER_OVERLAY_SOURCE,
  ENCOUNTER_VISITOR_LAYER,
  encounterOverlay,
  visitor2DPose,
} from './encounterLayers.ts';
import { encounterIcon, encounterIconSources, encounterSvg } from './encounterIcons.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const times = encounterTimes(route, Y);
const at = (t: number): JourneyState => getJourneyState(route, Y, t);

describe('encounter overlay (specs/024 FR-008)', () => {
  it('shows the kind picture at the gift-bringer during an encounter', () => {
    const first = times[0]!;
    const state = at(first.startUtc + 60_000);
    const fc = encounterOverlay(state, 'globe');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.properties.icon).toBe(encounterIcon(first.kind));
    expect(fc.features[0]!.geometry.coordinates[0]).toBeCloseTo(state.position.lon, 6);
  });

  it('is empty before, between and after encounters', () => {
    expect(encounterOverlay(at(times[0]!.startUtc - 1), 'globe').features).toEqual([]);
    expect(encounterOverlay(at(times[0]!.endUtc + 1), 'globe').features).toEqual([]);
  });

  it('slides in, holds and slides away', () => {
    const current = at(times[0]!.startUtc).encounter.current!;
    expect(visitor2DPose(null)).toBeNull();
    expect(visitor2DPose({ ...current, phase: 'arrive', phaseProgress: 0 })?.opacity).toBe(0);
    expect(visitor2DPose({ ...current, phase: 'act', phaseProgress: 0.5 })).toEqual({
      offset: [-46, -30],
      opacity: 1,
    });
    expect(visitor2DPose({ ...current, phase: 'leave', phaseProgress: 1 })?.opacity).toBe(0);
  });

  it('stays at its rest place with reduced motion, only fading', () => {
    const current = at(times[0]!.startUtc).encounter.current!;
    expect(visitor2DPose({ ...current, phase: 'arrive', phaseProgress: 0.1 }, true)).toEqual({
      offset: [-46, -30],
      opacity: 0.4,
    });
    expect(visitor2DPose({ ...current, phase: 'leave', phaseProgress: 0.5 }, true)?.offset).toEqual(
      [-46, -30],
    );
  });

  it('adds its source and layer once', () => {
    const sources = new Set<string>();
    const layers: { id: string; layout?: Record<string, unknown> }[] = [];
    const map = {
      getSource: (id: string) => (sources.has(id) ? {} : undefined),
      addSource: (id: string) => sources.add(id),
      getLayer: (id: string) => layers.find((l) => l.id === id),
      addLayer: (l: never) => layers.push(l),
    };
    addEncounterLayers(map);
    addEncounterLayers(map);
    expect([...sources]).toEqual([ENCOUNTER_OVERLAY_SOURCE]);
    expect(layers.map((l) => l.id)).toEqual([ENCOUNTER_VISITOR_LAYER]);
  });
});

describe('encounter pictures', () => {
  it('has a valid SVG for every kind', () => {
    expect(encounterIconSources().map((s) => s.id)).toEqual(ENCOUNTER_KINDS.map(encounterIcon));
    for (const kind of ENCOUNTER_KINDS) {
      expect(encounterSvg(kind)).toMatch(/^<svg [^>]+>.+<\/svg>$/);
    }
  });
});
