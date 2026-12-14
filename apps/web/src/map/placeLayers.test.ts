import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePlaces } from '@santa/core';
import {
  addPlaceLayers,
  applyPlacePaint,
  CONTINENT_LABEL_LAYER,
  FAR_MAX_ZOOM,
  LANDMARK_LAYER,
  landmarkFeatures,
  MIDDLE_MIN_ZOOM,
  OCEAN_LABEL_LAYER,
  PLACE_LABELS_SOURCE,
  PLACE_LANDMARKS_SOURCE,
  PLACE_LAYERS,
  PLACE_RIVERS_SOURCE,
  placeLabelFeatures,
  placeLayerSpecs,
  placePaint,
  REGION_LABEL_LAYER,
  RIVER_LABEL_LAYER,
  riverFeatures,
  type PlaceLayerMap,
} from './placeLayers.ts';
import { FOLLOW_MIN_ZOOM_3D } from './follow.ts';

const data = parsePlaces(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/places.json'),
      'utf8',
    ),
  ),
);

describe('place features', () => {
  it('makes one label point per named area, countries excluded (the basemap names them)', () => {
    const labels = placeLabelFeatures(data);
    const labelled = data.areas.filter((a) => a.kind !== 'country' && a.label);
    expect(labels.features).toHaveLength(labelled.length);
    expect(labels.features.some((f) => f.properties.kind === ('country' as string))).toBe(false);
    const pacific = labels.features.find((f) => f.properties.name === 'Pacific Ocean');
    expect(pacific?.properties.kind).toBe('ocean');
  });

  it('ranks bigger areas first (lower sort key)', () => {
    const labels = placeLabelFeatures(data).features;
    const rank = (name: string) => labels.find((f) => f.properties.name === name)?.properties.rank;
    expect(rank('Sahara')).toBeLessThan(rank('Alps') ?? -Infinity);
  });

  it('makes one line feature per river and one point per landmark with its picture', () => {
    expect(riverFeatures(data).features).toHaveLength(data.rivers.length);
    const landmarks = landmarkFeatures(data).features;
    expect(landmarks).toHaveLength(data.landmarks.length);
    const giza = landmarks.find((f) => f.properties.id === 'pyramids-giza');
    expect(giza?.properties).toMatchObject({ kind: 'built', icon: 'geo-landmark-built' });
    const everest = landmarks.find((f) => f.properties.id === 'mount-everest');
    expect(everest?.properties.icon).toBe('geo-landmark-natural');
  });
});

describe('placeLayerSpecs (contracts/ui-and-data.md)', () => {
  const specs = placeLayerSpecs('night');
  const spec = (id: string) => specs.find((s) => s.id === id);

  it('has the five layers bottom to top: landmark, river, region, continent, ocean', () => {
    expect(specs.map((s) => s.id)).toEqual([...PLACE_LAYERS]);
    expect(PLACE_LAYERS).toEqual([
      LANDMARK_LAYER,
      RIVER_LABEL_LAYER,
      REGION_LABEL_LAYER,
      CONTINENT_LABEL_LAYER,
      OCEAN_LABEL_LAYER,
    ]);
  });

  it('names continents and oceans only from far out, the rest only from the middle tier', () => {
    expect(spec(CONTINENT_LABEL_LAYER)).toMatchObject({ maxzoom: FAR_MAX_ZOOM });
    expect(spec(CONTINENT_LABEL_LAYER)?.minzoom).toBeUndefined();
    expect(spec(OCEAN_LABEL_LAYER)).toMatchObject({ maxzoom: 5.5 });
    expect(spec(REGION_LABEL_LAYER)).toMatchObject({ minzoom: MIDDLE_MIN_ZOOM, maxzoom: 8 });
    expect(spec(RIVER_LABEL_LAYER)).toMatchObject({ minzoom: MIDDLE_MIN_ZOOM, maxzoom: 9 });
    expect(spec(LANDMARK_LAYER)).toMatchObject({ minzoom: MIDDLE_MIN_ZOOM });
    // The middle tier is there at the globe's tilted follow view (zoom 4, FOLLOW_MIN_ZOOM_3D)
    // and overlaps the far tier while the continent names fade out (spec FR-007).
    expect(MIDDLE_MIN_ZOOM).toBeLessThanOrEqual(FOLLOW_MIN_ZOOM_3D - 0.5);
    expect(FAR_MAX_ZOOM).toBeGreaterThan(FOLLOW_MIN_ZOOM_3D);
  });

  it('reads each layer from its source, with filters by kind', () => {
    expect(spec(CONTINENT_LABEL_LAYER)).toMatchObject({
      source: PLACE_LABELS_SOURCE,
      filter: ['==', ['get', 'kind'], 'continent'],
    });
    expect(spec(OCEAN_LABEL_LAYER)).toMatchObject({
      source: PLACE_LABELS_SOURCE,
      filter: ['==', ['get', 'kind'], 'ocean'],
    });
    expect(spec(REGION_LABEL_LAYER)?.filter).toEqual([
      'match',
      ['get', 'kind'],
      ['sea', 'lake', 'region'],
      true,
      false,
    ]);
    expect(spec(RIVER_LABEL_LAYER)?.source).toBe(PLACE_RIVERS_SOURCE);
    expect(spec(LANDMARK_LAYER)?.source).toBe(PLACE_LANDMARKS_SOURCE);
  });

  it('never lets names overlap each other (FR-008)', () => {
    for (const s of specs) expect(s.layout?.['text-allow-overlap'], s.id).toBe(false);
    expect(spec(LANDMARK_LAYER)?.layout?.['icon-allow-overlap']).toBe(false);
  });

  it('writes water and regions in italics, continents in bold (FR-011)', () => {
    for (const id of [OCEAN_LABEL_LAYER, REGION_LABEL_LAYER, RIVER_LABEL_LAYER]) {
      expect(spec(id)?.layout?.['text-font'], id).toEqual(['Noto Sans Italic']);
    }
    expect(spec(CONTINENT_LABEL_LAYER)?.layout?.['text-font']).toEqual(['Noto Sans Bold']);
    expect(spec(RIVER_LABEL_LAYER)?.layout?.['symbol-placement']).toBe('line');
  });

  it('takes its paint from the basemap', () => {
    const satellite = placeLayerSpecs('satellite');
    for (const s of satellite) {
      expect(s.paint, s.id).toMatchObject(placePaint('satellite')[s.id as LayerId]);
    }
  });
});

type LayerId = (typeof PLACE_LAYERS)[number];

describe('placePaint (FR-012)', () => {
  it('uses darker, wider halos over imagery for every layer', () => {
    for (const id of PLACE_LAYERS) {
      const night = placePaint('night')[id];
      const satellite = placePaint('satellite')[id];
      expect(Object.keys(satellite).sort(), id).toEqual(Object.keys(night).sort());
      expect(satellite['text-halo-width'], id).toBeGreaterThan(Number(night['text-halo-width']));
    }
  });
});

/** A fake map that records what was added, in style order. */
function fakeMap(order: string[] = ['land', 'country-label', 'city-label', 'stops']) {
  const sources = new Map<string, unknown>();
  const images = new Set<string>();
  const layers = [...order];
  const map = {
    getSource: (id: string) => sources.get(id),
    addSource: (id: string, source: unknown) => {
      if (sources.has(id)) throw new Error(`source ${id} exists`);
      sources.set(id, source);
    },
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    addLayer: (layer: { id: string }, before?: string) => {
      if (layers.includes(layer.id)) throw new Error(`layer ${layer.id} exists`);
      const at = before === undefined ? layers.length : layers.indexOf(before);
      layers.splice(at, 0, layer.id);
    },
    hasImage: (id: string) => images.has(id),
    addImage: (id: string) => {
      images.add(id);
    },
    getLayersOrder: () => [...layers],
  };
  return { map: map as unknown as PlaceLayerMap, layers, sources, images };
}

const loadIcon = () => Promise.resolve({} as HTMLImageElement);

describe('addPlaceLayers', () => {
  it('puts the names right above the city names, below every journey layer (FR-009)', async () => {
    const env = fakeMap();
    await addPlaceLayers(env.map, data, 'night', loadIcon);
    expect(env.layers).toEqual(['land', 'country-label', 'city-label', ...PLACE_LAYERS, 'stops']);
    expect([...env.sources.keys()].sort()).toEqual(
      [PLACE_LABELS_SOURCE, PLACE_LANDMARKS_SOURCE, PLACE_RIVERS_SOURCE].sort(),
    );
    expect([...env.images].sort()).toEqual(['geo-landmark-built', 'geo-landmark-natural']);
  });

  it('is idempotent', async () => {
    const env = fakeMap();
    await addPlaceLayers(env.map, data, 'night', loadIcon);
    await addPlaceLayers(env.map, data, 'satellite', loadIcon);
    expect(env.layers.filter((id) => id.startsWith('geo-'))).toEqual([...PLACE_LAYERS]);
  });

  it('still adds the names when a picture fails to load', async () => {
    const env = fakeMap();
    await addPlaceLayers(env.map, data, 'night', () => Promise.reject(new Error('nope')));
    expect(env.layers).toContain(LANDMARK_LAYER);
    expect(env.images.size).toBe(0);
  });
});

it('adds nothing when the caller gave up while the pictures loaded (a replaced style)', async () => {
  const env = fakeMap();
  await addPlaceLayers(env.map, data, 'night', loadIcon, () => true);
  expect(env.layers.some((id) => id.startsWith('geo-'))).toBe(false);
  expect(env.sources.size).toBe(0);
});

describe('applyPlacePaint', () => {
  it('restyles the place layers present and skips absent ones', () => {
    const set: string[] = [];
    applyPlacePaint(
      {
        getLayer: (id) => (id === OCEAN_LABEL_LAYER ? {} : undefined),
        setPaintProperty: (layer, name) => {
          set.push(`${layer}/${name}`);
        },
      },
      'satellite',
    );
    expect(set.length).toBeGreaterThan(0);
    expect(set.every((entry) => entry.startsWith(`${OCEAN_LABEL_LAYER}/`))).toBe(true);
  });
});
