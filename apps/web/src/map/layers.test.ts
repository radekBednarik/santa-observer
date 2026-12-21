import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  daylightAt,
  getJourneyState,
  parseRoute,
  sunPosition,
  type JourneyState,
} from '@santa/core';
import {
  addJourneyLayers,
  applyBringerStyle,
  trailImage,
  bindStopClicks,
  GIFT_POPS_LAYER,
  GIFT_POPS_SOURCE,
  giftDaylightStates,
  giftPopsCollection,
  setFlatGiftsVisible,
  VISITED_GIFTS_LAYER,
  SANTA_MARKER_MAX_LAT,
  setHomeIconVisible,
  homeFeature,
  HOME_LAYER,
  santaFeature,
  stopsCollection,
  travelledFeature,
  type JourneyLayerMap,
} from './layers.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);

const atPole = {
  ...getJourneyState(route, 2026, 0),
  position: { lat: 90, lon: 0 },
  headingDeg: 180,
};

describe('santaFeature', () => {
  it('places Santa with his heading', () => {
    const state: JourneyState = {
      ...atPole,
      position: { lat: 50.08, lon: 14.44 },
      headingDeg: 271,
    };
    expect(santaFeature(state, 'globe')).toEqual({
      type: 'Feature',
      properties: { heading: 271, daylight: 1 },
      geometry: { type: 'Point', coordinates: [14.44, 50.08] },
    });
  });

  it('keeps the 2D marker just inside the map near the pole, and unclamped on the globe', () => {
    expect(santaFeature(atPole, 'mercator').geometry.coordinates).toEqual([
      0,
      SANTA_MARKER_MAX_LAT,
    ]);
    expect(santaFeature(atPole, 'globe').geometry.coordinates).toEqual([0, 90]);
  });
});

describe('travelledFeature', () => {
  it('starts the 2D path under the sleigh near the pole (same display limit as the marker)', () => {
    const tip = travelledFeature(
      [
        [10, 90],
        [10, 84],
      ],
      'mercator',
    ).geometry.coordinates.at(-1);
    const marker = santaFeature({ ...atPole, position: { lat: 84, lon: 10 } }, 'mercator');
    expect(tip).toEqual(marker.geometry.coordinates);
  });

  it('keeps true latitudes on the globe', () => {
    const line = travelledFeature(
      [
        [10, 90],
        [10, 84],
      ],
      'globe',
    );
    expect(line.geometry.coordinates).toEqual([
      [10, 90],
      [10, 84],
    ]);
  });

  it('keeps unwrapped longitudes and clamps polar latitudes in mercator', () => {
    const line = travelledFeature(
      [
        [-150, 90],
        [-150, 80],
        [188, -14],
      ],
      'mercator',
    );
    expect(line.geometry.coordinates).toEqual([
      [-150, SANTA_MARKER_MAX_LAT],
      [-150, 80],
      [188, -14],
    ]);
  });
});

describe('stopsCollection', () => {
  it('has one point per stop with its index as feature id', () => {
    const collection = stopsCollection(route);
    expect(collection.features).toHaveLength(route.stops.length);
    const third = collection.features[2]!;
    expect(third.id).toBe(2);
    expect(third.properties).toEqual({ index: 2, name: route.stops[2]!.name });
    expect(third.geometry.coordinates).toEqual([route.stops[2]!.lon, route.stops[2]!.lat]);
  });
});

function fakeMap() {
  const sources = new Set<string>();
  const layers = new Set<string>();
  const images = new Set<string>();
  const specs = new Map<string, { id: string; paint?: Record<string, unknown> }>();
  const sourceSpecs = new Map<string, unknown>();
  const map = {
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    addSource: (id: string, spec: unknown) => {
      if (sources.has(id)) throw new Error(`Source "${id}" already exists`);
      sources.add(id);
      sourceSpecs.set(id, spec);
    },
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    addLayer: (layer: { id: string }) => {
      if (layers.has(layer.id)) throw new Error(`Layer "${layer.id}" already exists`);
      layers.add(layer.id);
      specs.set(layer.id, layer);
    },
    hasImage: (id: string) => images.has(id),
    addImage: (id: string) => {
      images.add(id);
    },
  } as unknown as JourneyLayerMap;
  return { map, sources, layers, images, specs, sourceSpecs };
}

const icon = () => Promise.resolve({} as HTMLImageElement);

describe('addJourneyLayers', () => {
  it('can run twice (StrictMode, style reload) without throwing', async () => {
    const env = fakeMap();
    await Promise.all([
      addJourneyLayers(env.map, route, icon),
      addJourneyLayers(env.map, route, icon),
    ]);
    await addJourneyLayers(env.map, route, icon);
    expect([...env.sources].sort()).toEqual([
      'area',
      'gift-pops',
      'home',
      'stops',
      'travelled',
      'travelled-glow',
      'travelled-glow-head',
      'travelled-head',
    ]);
    expect([...env.layers]).toEqual([
      'travelled-glow',
      'travelled-glow-head',
      'travelled',
      'travelled-head',
      'stops',
      'visited-gifts',
      'gift-pops',
      'area',
      'home',
    ]);
    expect([...env.images].sort()).toEqual([
      'encounter-balloons',
      'encounter-geese',
      'encounter-jets',
      'encounter-parallel',
      'encounter-station',
      'encounter-stork',
      'encounter-ufo',
      'gift-0',
      'gift-1',
      'gift-2',
      'gift-3',
      'gift-4',
      'gift-5',
      'gift-soft-0',
      'gift-soft-1',
      'gift-soft-2',
      'gift-soft-3',
      'helper-angels',
      'helper-angels-rope',
      'helper-plane',
      'helper-plane-rope',
      'home',
      'home-stable',
      'lights',
      'stand-cocoa',
      'stand-cocoa-used',
      'stand-eggnog',
      'stand-eggnog-used',
      'stardust',
    ]);
  });

  it('loads the map pictures under the base path', async () => {
    const env = fakeMap();
    const loadIcon = vi.fn(icon);
    await addJourneyLayers(env.map, route, loadIcon);
    expect(loadIcon).toHaveBeenCalledWith('/test-base/icons/home.svg');
  });

  it('adds sources and layers before the icon loads, and survives an icon failure', async () => {
    const env = fakeMap();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const rejects: ((e: Error) => void)[] = [];
    const pending = addJourneyLayers(
      env.map,
      route,
      () =>
        new Promise<HTMLImageElement>((_, r) => {
          rejects.push(r);
        }),
    );
    expect(env.layers.size).toBe(9);
    // The trail patterns are made in code, so the path never draws without them.
    expect([...env.images]).toEqual(['lights', 'stardust']);
    for (const reject of rejects) reject(new Error('decode failed'));
    await expect(pending).resolves.toBeUndefined();
    expect([...env.images]).toEqual(['lights', 'stardust']);
    error.mockRestore();
  });
});

describe('Christmas-lights trail (specs/011 US3)', () => {
  it('draws the flown path as a light string over a soft glow', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const lights = env.specs.get('travelled') as unknown as {
      source: string;
      paint: Record<string, unknown>;
    };
    const glow = env.specs.get('travelled-glow') as unknown as {
      source: string;
      paint: Record<string, unknown>;
    };
    expect(lights.source).toBe('travelled');
    expect(lights.paint['line-pattern']).toBe('lights');
    // Its own source with line metrics: they would stretch the bulbs' pattern (specs/015 R7).
    expect(glow.source).toBe('travelled-glow');
    expect(env.sourceSpecs.get('travelled-glow')).toMatchObject({ lineMetrics: true });
    expect(env.sourceSpecs.get('travelled')).not.toHaveProperty('lineMetrics');
    expect(glow.paint['line-blur']).toBeGreaterThan(0);
    expect(JSON.stringify(glow.paint['line-gradient'])).toContain('line-progress');
  });

  it('draws the current leg with the same paint, from its own sources (specs/019 R5)', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const head = env.specs.get('travelled-head') as unknown as { source: string; paint: unknown };
    const glowHead = env.specs.get('travelled-glow-head') as unknown as {
      source: string;
      paint: unknown;
    };
    expect(head.source).toBe('travelled-head');
    expect(head.paint).toEqual((env.specs.get('travelled') as unknown as { paint: unknown }).paint);
    expect(glowHead.source).toBe('travelled-glow-head');
    expect(glowHead.paint).toEqual(
      (env.specs.get('travelled-glow') as unknown as { paint: unknown }).paint,
    );
    expect(env.sourceSpecs.get('travelled-glow-head')).toMatchObject({ lineMetrics: true });
    expect(env.sourceSpecs.get('travelled-head')).not.toHaveProperty('lineMetrics');
  });
});

describe('visited-city gifts (specs/011 US1)', () => {
  it('draws a gift picture on visited stops only, coloured by the stop place', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const gifts = env.specs.get(VISITED_GIFTS_LAYER) as unknown as {
      source: string;
      type: string;
      layout: Record<string, unknown>;
      paint: Record<string, unknown>;
    };
    expect(gifts.type).toBe('symbol');
    expect(gifts.source).toBe('stops');
    expect(JSON.stringify(gifts.layout['icon-image'])).toContain('"%"');
    expect(gifts.layout['icon-allow-overlap']).toBe(true);
    expect(gifts.layout['icon-ignore-placement']).toBe(true);
    const opacity = JSON.stringify(gifts.paint['icon-opacity']);
    expect(opacity).toContain('visited');
    expect(opacity).toContain('popping');
  });

  it('hides the dot of a visited stop under its gift', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const opacity = env.specs.get('stops')?.paint?.['circle-opacity'] as unknown[];
    // ['case', next, 1, visited, 0, upcoming]
    expect(opacity[4]).toBe(0);
  });

  it('draws popping gifts from their own source, sized by the pop', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const pops = env.specs.get(GIFT_POPS_LAYER) as unknown as {
      source: string;
      layout: Record<string, unknown>;
    };
    expect(pops.source).toBe(GIFT_POPS_SOURCE);
    expect(JSON.stringify(pops.layout['icon-size'])).toContain('"scale"');
  });

  it('builds pop features at their stops', () => {
    const collection = giftPopsCollection(route, [{ stopIndex: 7, scale: 1.2 }]);
    expect(collection.features).toEqual([
      {
        type: 'Feature',
        properties: { index: 7, scale: 1.2, daylight: 1 },
        geometry: { type: 'Point', coordinates: [route.stops[7]!.lon, route.stops[7]!.lat] },
      },
    ]);
  });

  it('shows or hides both gift layers together', () => {
    const calls: [string, string][] = [];
    const map = {
      getLayer: () => ({}),
      setLayoutProperty: (id: string, _name: string, value: string) => {
        calls.push([id, value]);
      },
    };
    setFlatGiftsVisible(map, false);
    expect(calls).toEqual([
      [VISITED_GIFTS_LAYER, 'none'],
      [GIFT_POPS_LAYER, 'none'],
    ]);
  });
});

describe('next stop and My location rings', () => {
  // ['interpolate', ['linear'], ['zoom'], 1, a, 6, b] or a ['case', ...] at each stop.
  const at = (expr: unknown, zoom: 1 | 6): unknown => {
    const parts = expr as unknown[];
    return parts[parts.indexOf(zoom) + 1];
  };
  const nextValue = (caseExpr: unknown) => (caseExpr as unknown[])[2];

  it('keeps the area ring outside the next-stop marker at every zoom, in another colour', async () => {
    const env = fakeMap();
    await addJourneyLayers(env.map, route, icon);
    const stops = env.specs.get('stops')?.paint ?? {};
    const area = env.specs.get('area')?.paint ?? {};
    const nextStroke = nextValue(stops['circle-stroke-width']) as number;
    for (const zoom of [1, 6] as const) {
      const nextOuter = (nextValue(at(stops['circle-radius'], zoom)) as number) + nextStroke;
      expect(at(area['circle-radius'], zoom) as number).toBeGreaterThan(nextOuter);
    }
    expect(nextValue(stops['circle-stroke-color'])).not.toBe(area['circle-stroke-color']);
  });
});

describe('bindStopClicks', () => {
  type Handler = (e: { point: { x: number; y: number } }) => void;
  // Two stops rendered at known pixels: #7 at (100,100) and #8 at (108,100).
  const rendered = [
    { index: 7, at: { x: 100, y: 100 } },
    { index: 8, at: { x: 108, y: 100 } },
  ];
  function clickMap() {
    const handlers = new Map<string, Handler>();
    const canvas = { style: { cursor: '' } };
    return {
      canvas,
      handlers,
      map: {
        on: (type: string, h: Handler) => handlers.set(type, h),
        off: (type: string) => handlers.delete(type),
        queryRenderedFeatures: (box: [[number, number], [number, number]]) =>
          rendered
            .filter(
              ({ at }) =>
                at.x >= box[0][0] && at.x <= box[1][0] && at.y >= box[0][1] && at.y <= box[1][1],
            )
            .map(({ index, at }) => ({
              properties: { index },
              geometry: { type: 'Point', coordinates: [at.x, at.y] },
            })),
        project: ([x, y]: [number, number]) => ({ x, y }),
        getCenter: () => ({ lng: 100 }),
        getCanvas: () => canvas,
      },
    };
  }

  it('selects the nearest stop within the touch hit radius', () => {
    const env = clickMap();
    const onSelect = vi.fn();
    bindStopClicks(env.map, onSelect);
    env.handlers.get('click')?.({ point: { x: 106, y: 109 } }); // 2.8 px from #8, 10.8 from #7
    expect(onSelect).toHaveBeenLastCalledWith(8);
    env.handlers.get('click')?.({ point: { x: 92, y: 100 } }); // 8 px left of #7
    expect(onSelect).toHaveBeenLastCalledWith(7);
  });

  it('opens a refreshment stand before a stop under the same click (specs/016)', () => {
    const env = clickMap();
    const query = env.map.queryRenderedFeatures;
    env.map.queryRenderedFeatures = (box, options?: { layers: string[] }) =>
      options?.layers[0] === 'stands'
        ? query(box).filter((f) => f.properties.index === 8)
        : query(box);
    const onSelect = vi.fn();
    const onStand = vi.fn();
    bindStopClicks(env.map, onSelect, { layer: 'stands', onSelect: onStand });
    env.handlers.get('click')?.({ point: { x: 106, y: 100 } });
    expect(onStand).toHaveBeenLastCalledWith(8);
    expect(onSelect).not.toHaveBeenCalled();
    env.handlers.get('click')?.({ point: { x: 92, y: 100 } });
    expect(onSelect).toHaveBeenLastCalledWith(7);
  });

  it('deselects when clicking away from any stop', () => {
    const env = clickMap();
    const onSelect = vi.fn();
    bindStopClicks(env.map, onSelect);
    env.handlers.get('click')?.({ point: { x: 300, y: 300 } });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  /** Stops as in clickMap, plus landmarks on their own layer (specs/020). */
  function landmarkMap(
    landmarks: { id: string; at: { x: number; y: number } }[],
    layer = 'geo-landmark',
  ) {
    const env = clickMap();
    const query = env.map.queryRenderedFeatures;
    const withLayers = Object.assign(env.map, {
      getLayer: (id: string) => (id === layer ? { id } : undefined),
      queryRenderedFeatures: (
        box: [[number, number], [number, number]],
        options?: { layers: string[] },
      ) =>
        options?.layers[0] === layer
          ? landmarks
              .filter(
                ({ at }) =>
                  at.x >= box[0][0] && at.x <= box[1][0] && at.y >= box[0][1] && at.y <= box[1][1],
              )
              .map(({ id, at }) => ({
                properties: { id },
                geometry: { type: 'Point', coordinates: [at.x, at.y] },
              }))
          : query(box),
    });
    return { ...env, map: withLayers };
  }

  it('opens a landmark under a click away from stops, and a stop wins over a landmark (specs/020)', () => {
    const env = landmarkMap([
      { id: 'giza', at: { x: 200, y: 200 } },
      { id: 'near-stop', at: { x: 104, y: 100 } },
    ]);
    const onSelect = vi.fn();
    const onLandmark = vi.fn();
    bindStopClicks(env.map, onSelect, undefined, {
      layers: ['geo-landmark', 'geo-landmark-highlight'],
      onSelect: onLandmark,
    });
    env.handlers.get('click')?.({ point: { x: 203, y: 198 } });
    expect(onLandmark).toHaveBeenLastCalledWith('giza');
    expect(onSelect).not.toHaveBeenCalled();
    // A stop under the same click wins (FR-009).
    env.handlers.get('click')?.({ point: { x: 103, y: 100 } });
    expect(onSelect).toHaveBeenLastCalledWith(7);
    expect(onLandmark).toHaveBeenCalledTimes(1);
  });

  it('finds the highlighted landmark, which is on its own layer (specs/022 FR-012)', () => {
    const env = landmarkMap([{ id: 'giza', at: { x: 200, y: 200 } }], 'geo-landmark-highlight');
    const onLandmark = vi.fn();
    bindStopClicks(env.map, vi.fn(), undefined, {
      layers: ['geo-landmark', 'geo-landmark-highlight'],
      onSelect: onLandmark,
    });
    env.handlers.get('click')?.({ point: { x: 200, y: 200 } });
    expect(onLandmark).toHaveBeenLastCalledWith('giza');
  });

  it('closes the landmark card on a click away from everything (FR-010)', () => {
    const env = landmarkMap([{ id: 'giza', at: { x: 200, y: 200 } }]);
    const onSelect = vi.fn();
    const onLandmark = vi.fn();
    bindStopClicks(env.map, onSelect, undefined, {
      layers: ['geo-landmark', 'geo-landmark-highlight'],
      onSelect: onLandmark,
    });
    env.handlers.get('click')?.({ point: { x: 400, y: 400 } });
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(onLandmark).toHaveBeenLastCalledWith(null);
  });

  it('shows a pointer over a landmark, and does not query it before its layer exists', () => {
    const env = landmarkMap([{ id: 'giza', at: { x: 200, y: 200 } }]);
    bindStopClicks(env.map, vi.fn(), undefined, {
      layers: ['geo-landmark', 'geo-landmark-highlight'],
      onSelect: vi.fn(),
    });
    env.handlers.get('mousemove')?.({ point: { x: 201, y: 201 } });
    expect(env.canvas.style.cursor).toBe('pointer');

    const missing = landmarkMap([{ id: 'giza', at: { x: 200, y: 200 } }]);
    missing.map.getLayer = () => undefined;
    const onLandmark = vi.fn();
    bindStopClicks(missing.map, vi.fn(), undefined, {
      layers: ['geo-landmark', 'geo-landmark-highlight'],
      onSelect: onLandmark,
    });
    missing.handlers.get('click')?.({ point: { x: 200, y: 200 } });
    expect(onLandmark).toHaveBeenLastCalledWith(null);
  });

  it('shows a pointer near a stop and unbinds cleanly', () => {
    const env = clickMap();
    const unbind = bindStopClicks(env.map, vi.fn());
    env.handlers.get('mousemove')?.({ point: { x: 101, y: 103 } });
    expect(env.canvas.style.cursor).toBe('pointer');
    env.handlers.get('mousemove')?.({ point: { x: 400, y: 400 } });
    expect(env.canvas.style.cursor).toBe('');
    unbind();
    expect(env.handlers.size).toBe(0);
  });

  it('selects stops drawn in a neighbouring world copy (across the antimeridian)', () => {
    // Map centred at 175°E, 10 px per degree, no wrapping in project() (like MapLibre).
    const handlers = new Map<string, Handler>();
    const toPx = (lon: number) => 400 + (lon - 175) * 10;
    const stopLon = -176.6; // drawn at 183.4°E in the copy east of the centre: x = 484
    const map = {
      on: (type: string, h: Handler) => handlers.set(type, h),
      off: (type: string) => handlers.delete(type),
      queryRenderedFeatures: () => [
        { properties: { index: 3 }, geometry: { type: 'Point', coordinates: [stopLon, 0] } },
      ],
      project: ([lon]: [number, number]) => ({ x: toPx(lon), y: 300 }),
      getCenter: () => ({ lng: 175 }),
      getCanvas: () => ({ style: { cursor: '' } }),
    };
    const onSelect = vi.fn();
    bindStopClicks(map, onSelect);
    handlers.get('click')?.({ point: { x: 484, y: 300 } });
    expect(onSelect).toHaveBeenLastCalledWith(3);
  });
});

describe('applyBringerStyle (specs/012)', () => {
  const recorder = (present = true) => {
    const calls: [string, string, string, unknown][] = [];
    return {
      calls,
      map: {
        getLayer: () => (present ? {} : undefined),
        setLayoutProperty: (layer: string, name: string, value: unknown) =>
          calls.push(['layout', layer, name, value]),
        setPaintProperty: (layer: string, name: string, value: unknown) =>
          calls.push(['paint', layer, name, value]),
      },
    };
  };
  const value = (calls: [string, string, string, unknown][], layer: string, name: string) =>
    calls.find(([, l, n]) => l === layer && n === name)?.[3];

  it('dresses the layers for Ježíšek: his picture, stardust, a warm glow and soft gifts', () => {
    const { calls, map } = recorder();
    applyBringerStyle(map, 'jezisek');
    expect(value(calls, 'home', 'icon-image')).toBe('home-stable');
    expect(value(calls, 'travelled', 'line-pattern')).toBe('stardust');
    expect(value(calls, 'travelled-glow', 'line-color')).toBe('#fff1c1');
    expect(value(calls, 'travelled-glow', 'visibility')).toBe('visible');
    expect(value(calls, 'travelled-head', 'line-pattern')).toBe('stardust');
    expect(value(calls, 'travelled-glow-head', 'line-color')).toBe('#fff1c1');
    expect(value(calls, 'travelled-glow-head', 'visibility')).toBe('visible');
    for (const layer of ['visited-gifts', 'gift-pops']) {
      expect(value(calls, layer, 'icon-image')).toEqual([
        'concat',
        'gift-soft-',
        ['to-string', ['%', ['get', 'index'], 4]],
      ]);
    }
  });

  it("restores Santa's sleigh, lights and gifts", () => {
    const { calls, map } = recorder();
    applyBringerStyle(map, 'santa');
    expect(value(calls, 'home', 'icon-image')).toBe('home');
    expect(value(calls, 'travelled', 'line-pattern')).toBe('lights');
    expect(value(calls, 'travelled-glow', 'line-color')).toBe('#ffd166');
    // The light string alone: no yellow glow line under it (user feedback on specs/016).
    expect(value(calls, 'travelled-glow', 'visibility')).toBe('none');
    expect(value(calls, 'travelled-head', 'line-pattern')).toBe('lights');
    expect(value(calls, 'travelled-glow-head', 'visibility')).toBe('none');
    expect(value(calls, 'visited-gifts', 'icon-image')).toEqual([
      'concat',
      'gift-',
      ['to-string', ['%', ['get', 'index'], 6]],
    ]);
    expect(trailImage('santa')).toBe('lights');
    expect(trailImage('jezisek')).toBe('stardust');
  });

  it('skips layers that are not there yet', () => {
    const { calls, map } = recorder(false);
    applyBringerStyle(map, 'jezisek');
    expect(calls).toEqual([]);
  });
});

describe('homeFeature (specs/014 FR-013)', () => {
  const route = {
    home: { lat: 90, lon: 0 },
    landSpans: [[], []],
  } as unknown as Parameters<typeof homeFeature>[0];

  it("marks Santa's home at the North Pole, held inside the 2D map", () => {
    expect(homeFeature(route, 'santa', 'mercator').geometry.coordinates).toEqual([0, 82]);
    expect(homeFeature(route, 'santa', 'globe').geometry.coordinates).toEqual([0, 90]);
  });

  it("marks Ježíšek's home in Bethlehem", () => {
    const [lon, lat] = homeFeature(route, 'jezisek', 'mercator').geometry.coordinates;
    expect(lat).toBeCloseTo(31.705, 2);
    expect(lon).toBeCloseTo(35.202, 2);
  });
});

describe('setHomeIconVisible (specs/014 contracts/home-ui.md)', () => {
  it('toggles the flat home layer visibility, once the layer exists', () => {
    const calls: [string, string, string][] = [];
    const map = {
      getLayer: (id: string) => (id === HOME_LAYER ? {} : undefined),
      setLayoutProperty: (id: string, name: string, value: string) => {
        calls.push([id, name, value]);
      },
    };
    setHomeIconVisible(map, false);
    setHomeIconVisible(map, true);
    expect(calls).toEqual([
      [HOME_LAYER, 'visibility', 'none'],
      [HOME_LAYER, 'visibility', 'visible'],
    ]);
    const setLayoutProperty = vi.fn();
    setHomeIconVisible({ getLayer: () => undefined, setLayoutProperty }, false);
    expect(setLayoutProperty).not.toHaveBeenCalled();
  });
});

describe('daylight on the markers (specs/015 FR-014, FR-015, research R6)', () => {
  // Christmas Eve 22:00 UTC: Prague in night, New York in daylight.
  const sun = sunPosition(Date.parse('2026-12-24T22:00:00Z'));
  const prague = { lat: 50.08, lon: 14.44 };

  it("gives Santa's marker the daylight at his true position, also when drawn clamped", () => {
    const state: JourneyState = { ...atPole, position: prague, headingDeg: 10 };
    expect(santaFeature(state, 'mercator', sun).properties.daylight).toBe(
      daylightAt(sun, prague.lat, prague.lon),
    );
    expect(santaFeature(atPole, 'mercator', sun).properties.daylight).toBe(daylightAt(sun, 90, 0));
    expect(santaFeature(state, 'globe').properties.daylight).toBe(1);
  });

  it('gives the home marker the daylight at the home', () => {
    const homeRoute = {
      home: { lat: 90, lon: 0 },
      landSpans: [[], []],
    } as unknown as Parameters<typeof homeFeature>[0];
    expect(homeFeature(homeRoute, 'santa', 'mercator', sun).properties.daylight).toBe(0);
    expect(homeFeature(homeRoute, 'santa', 'mercator').properties.daylight).toBe(1);
  });

  it('gives popping gifts the daylight at their stop', () => {
    const stop = route.stops[7]!;
    const [feature] = giftPopsCollection(route, [{ stopIndex: 7, scale: 1 }], sun).features;
    expect(feature?.properties.daylight).toBe(daylightAt(sun, stop.lat, stop.lon));
  });

  it('lists the daylight of every visited stop, and only those', () => {
    const states = giftDaylightStates(route, 3, sun);
    expect(states.map(([index]) => index)).toEqual([0, 1, 2]);
    states.forEach(([index, value]) => {
      const stop = route.stops[index]!;
      expect(value).toBe(daylightAt(sun, stop.lat, stop.lon));
    });
    expect(giftDaylightStates(route, route.stops.length + 5, sun)).toHaveLength(route.stops.length);
    expect(giftDaylightStates(route, 0, sun)).toEqual([]);
  });

  it('dims the home and gift pictures by daylight', () => {
    const layers: { id: string; paint?: Record<string, unknown> }[] = [];
    const map = {
      getSource: () => undefined,
      addSource: () => undefined,
      getLayer: () => undefined,
      addLayer: (layer: { id: string; paint?: Record<string, unknown> }) => layers.push(layer),
      hasImage: () => true,
      addImage: () => undefined,
    } as unknown as JourneyLayerMap;
    void addJourneyLayers(map, route);
    const opacity = (id: string) =>
      JSON.stringify(layers.find((l) => l.id === id)?.paint?.['icon-opacity']);
    expect(opacity(HOME_LAYER)).toContain('"daylight"');
    expect(opacity(VISITED_GIFTS_LAYER)).toContain('"feature-state","daylight"');
    expect(opacity(GIFT_POPS_LAYER)).toContain('"daylight"');
  });
});
