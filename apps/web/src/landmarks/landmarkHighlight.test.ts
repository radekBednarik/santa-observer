import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Landmark } from '@santa/core';
import { TRAVELLED_GLOW_LAYER } from '../map/layers.ts';
import { LANDMARK_LAYER, PLACE_LAYERS } from '../map/placeLayers.ts';
import {
  createLandmarkHighlight,
  HIGHLIGHT_LAYER,
  PULSE_LAYER,
  RING_LAYER,
  type HighlightMap,
} from './landmarkHighlight.ts';

const LANDMARKS: Pick<Landmark, 'id' | 'name' | 'kind' | 'at'>[] = [
  { id: 'a', name: 'Alpha', kind: 'natural', at: [10, 20] },
  { id: 'b', name: 'Beta', kind: 'built', at: [30, 40] },
];

function setup() {
  const order: string[] = ['water', ...PLACE_LAYERS, 'stops'];
  const data: GeoJSON.FeatureCollection<GeoJSON.Point, { id: string }>[] = [];
  const filters: unknown[] = [];
  const paint = new Map<string, unknown>();
  let hasSource = false;
  const map: HighlightMap = {
    getSource: () =>
      hasSource ? { setData: (d: unknown) => data.push(d as (typeof data)[number]) } : undefined,
    addSource: () => {
      hasSource = true;
    },
    getLayer: (id) => (order.includes(id) ? {} : undefined),
    addLayer: (layer: { id: string }, before) => {
      order.splice(before ? order.indexOf(before) : order.length, 0, layer.id);
    },
    getLayersOrder: () => [...order],
    moveLayer: (id, before) => {
      order.splice(order.indexOf(id), 1);
      order.splice(before ? order.indexOf(before) : order.length, 0, id);
    },
    setFilter: (id, filter) => {
      filters.push([id, filter]);
    },
    setPaintProperty: (id, name, value) => {
      expect(id).toBe(PULSE_LAYER);
      paint.set(name, value);
    },
  };
  let still = false;
  const create = () => createLandmarkHighlight({ map, landmarks: LANDMARKS, isStill: () => still });
  const shown = () =>
    data.at(-1)?.features.map((f) => [f.properties.id, f.geometry.coordinates] as const);
  return {
    create,
    order,
    filters,
    paint,
    shown,
    setStill: (value: boolean) => {
      still = value;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('landmark highlight (specs/022 FR-006)', () => {
  it('draws above the place names and below the journey, once', () => {
    const { create, order } = setup();
    create();
    create();
    expect(order).toEqual([
      'water',
      ...PLACE_LAYERS,
      PULSE_LAYER,
      RING_LAYER,
      HIGHLIGHT_LAYER,
      'stops',
    ]);
  });

  it('is not dimmed by the night shading, and stays under the journey', () => {
    const { create, order } = setup();
    const top = [PULSE_LAYER, RING_LAYER, HIGHLIGHT_LAYER, TRAVELLED_GLOW_LAYER, 'stops'];
    const addShading = () => order.splice(order.indexOf(TRAVELLED_GLOW_LAYER), 0, 'shading');
    order.splice(order.indexOf('stops'), 0, TRAVELLED_GLOW_LAYER);
    // Whichever comes first.
    addShading();
    const highlight = create();
    expect(order.slice(-6)).toEqual(['shading', ...top]);
    highlight.set('a');
    order.splice(order.indexOf('shading'), 1);
    addShading();
    highlight.raise();
    expect(order.slice(-6)).toEqual(['shading', ...top]);
  });

  it('moves to the landmark and takes it out of the normal layer', () => {
    const { create, filters, shown } = setup();
    const highlight = create();
    highlight.set('a');
    expect(shown()).toEqual([['a', [10, 20]]]);
    expect(filters.at(-1)).toEqual([LANDMARK_LAYER, ['!=', ['get', 'id'], 'a']]);
    highlight.set('b');
    expect(shown()).toEqual([['b', [30, 40]]]);
  });

  it('leaves nothing behind when the tile closes or the landmark is unknown', () => {
    const { create, filters, shown } = setup();
    const highlight = create();
    for (const none of [null, 'unknown']) {
      highlight.set('a');
      highlight.set(none);
      expect(shown()).toEqual([]);
      expect(filters.at(-1)).toEqual([LANDMARK_LAYER, null]);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('pulses while a landmark is shown, and rests with reduced motion or in low quality', () => {
    const { create, paint, setStill } = setup();
    const pulse = () => [paint.get('circle-radius'), paint.get('circle-stroke-opacity')];
    const duration = () =>
      (paint.get('circle-radius-transition') as { duration: number } | undefined)?.duration;
    create().set('a');
    // From the ring at once, then growing and fading, over and over.
    for (let i = 0; i < 2; i++) {
      expect(pulse()).toEqual([22, 0.9]);
      expect(duration()).toBe(0);
      vi.advanceTimersByTime(150);
      expect(Number(pulse()[0])).toBeGreaterThan(22);
      expect(pulse()[1]).toBe(0);
      expect(duration()).toBe(1700);
      vi.advanceTimersByTime(1700);
    }
    setStill(true);
    vi.advanceTimersByTime(1850);
    expect(pulse()).toEqual([22, 0]);
    paint.clear();
    vi.advanceTimersByTime(5000);
    expect(paint.size).toBe(0);
  });

  it('stops without touching a style that may be gone', () => {
    const { create, filters, paint } = setup();
    const highlight = create();
    highlight.set('a');
    const before = filters.length;
    paint.clear();
    highlight.remove();
    vi.advanceTimersByTime(5000);
    expect(filters.length).toBe(before);
    expect(paint.size).toBe(0);
  });
});
