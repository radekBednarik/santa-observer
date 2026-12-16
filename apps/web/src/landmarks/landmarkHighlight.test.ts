import { describe, expect, it, vi } from 'vitest';
import type { Landmark } from '@santa/core';
import { LANDMARK_LAYER, PLACE_LAYERS } from '../map/placeLayers.ts';
import {
  createLandmarkHighlight,
  HIGHLIGHT_LAYER,
  type HighlightMap,
  type RingOptions,
} from './landmarkHighlight.ts';

const LANDMARKS: Pick<Landmark, 'id' | 'name' | 'kind' | 'at'>[] = [
  { id: 'a', name: 'Alpha', kind: 'natural', at: [10, 20] },
  { id: 'b', name: 'Beta', kind: 'built', at: [30, 40] },
];

function setup() {
  const order: string[] = ['water', ...PLACE_LAYERS, 'stops'];
  const data: { features: { properties: { id: string } }[] }[] = [];
  const filters: unknown[] = [];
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
    getLayersOrder: () => order,
    setFilter: (id, filter) => {
      filters.push([id, filter]);
    },
  };
  const rings: { at?: [number, number]; on: boolean; element: HTMLElement }[] = [];
  class Marker {
    ring: (typeof rings)[number];
    constructor(options: RingOptions) {
      this.ring = { on: false, element: options.element };
      rings.push(this.ring);
    }
    setLngLat(at: [number, number]) {
      this.ring.at = at;
    }
    addTo() {
      this.ring.on = true;
    }
    remove() {
      this.ring.on = false;
    }
  }
  const create = () => createLandmarkHighlight({ map, Marker, landmarks: LANDMARKS });
  const ids = () => data.at(-1)?.features.map((f) => f.properties.id);
  return { create, order, filters, rings, ids };
}

describe('landmark highlight (specs/022 FR-006)', () => {
  it('draws above the place names and below the journey, once', () => {
    const { create, order } = setup();
    create();
    create();
    expect(order).toEqual(['water', ...PLACE_LAYERS, HIGHLIGHT_LAYER, 'stops']);
  });

  it('moves the icon and the ring to the landmark and takes it out of the normal layer', () => {
    const { create, filters, rings, ids } = setup();
    const highlight = create();
    highlight.set('a');
    expect(ids()).toEqual(['a']);
    expect(rings[0]).toMatchObject({ at: [10, 20], on: true });
    expect(rings[0]?.element.getAttribute('aria-hidden')).toBe('true');
    expect(filters.at(-1)).toEqual([LANDMARK_LAYER, ['!=', ['get', 'id'], 'a']]);
    highlight.set('b');
    expect(ids()).toEqual(['b']);
    expect(rings[0]).toMatchObject({ at: [30, 40], on: true });
  });

  it('leaves nothing behind when the tile closes or the landmark is unknown', () => {
    const { create, filters, rings, ids } = setup();
    const highlight = create();
    for (const none of [null, 'unknown']) {
      highlight.set('a');
      highlight.set(none);
      expect(ids()).toEqual([]);
      expect(rings[0]?.on).toBe(false);
      expect(filters.at(-1)).toEqual([LANDMARK_LAYER, null]);
    }
  });

  it('removes its ring without touching a style that may be gone', () => {
    const { create, filters, rings } = setup();
    const highlight = create();
    highlight.set('a');
    const calls = vi.fn();
    filters.push = calls;
    highlight.remove();
    expect(rings[0]?.on).toBe(false);
    expect(calls).not.toHaveBeenCalled();
  });
});
