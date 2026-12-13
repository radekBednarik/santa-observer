import { describe, expect, it } from 'vitest';
import {
  createSantaMarker,
  SANTA_MARKER_PX,
  santaMarkerOpacity,
  santaMarkerPicture,
  santaMarkerSize,
  type SantaMarkerMap,
  type SantaMarkerOptions,
} from './santaMarker.ts';
import type { santaFeature } from './layers.ts';

type Feature = ReturnType<typeof santaFeature>;
const feature = (lon: number, lat: number, heading: number, daylight: number): Feature => ({
  type: 'Feature',
  properties: { heading, daylight },
  geometry: { type: 'Point', coordinates: [lon, lat] },
});

describe('santa marker helpers (specs/019 data-model.md)', () => {
  it('sizes the picture like the old icon: 32 px x 0.8 at zoom 1 to 1.2 at zoom 6, clamped', () => {
    expect(SANTA_MARKER_PX).toBe(32);
    expect(santaMarkerSize(0)).toBeCloseTo(32 * 0.8);
    expect(santaMarkerSize(1)).toBeCloseTo(32 * 0.8);
    expect(santaMarkerSize(3.5)).toBeCloseTo(32);
    expect(santaMarkerSize(6)).toBeCloseTo(32 * 1.2);
    expect(santaMarkerSize(12)).toBeCloseTo(32 * 1.2);
  });

  it('dims at night like the old icon: 0.75 + 0.25 x daylight', () => {
    expect(santaMarkerOpacity(1)).toBe(1);
    expect(santaMarkerOpacity(0)).toBe(0.75);
    expect(santaMarkerOpacity(0.5)).toBe(0.875);
  });

  it("shows the gift-bringer's own picture", () => {
    expect(santaMarkerPicture('santa', '/santa/')).toBe('/santa/icons/sleigh.svg');
    expect(santaMarkerPicture('jezisek', '/')).toBe('/icons/jezisek.svg');
  });
});

/** The picture currently shown. */
const shown = (element: HTMLElement) =>
  [...element.querySelectorAll('img')].find((image) => image.style.display !== 'none');

/** A stand-in for MapLibre's Marker that records what the wrapper asks of it. */
function fakes() {
  const record = {
    options: undefined as SantaMarkerOptions | undefined,
    lngLat: undefined as [number, number] | undefined,
    rotation: undefined as number | undefined,
    opacity: undefined as [string | undefined, string | undefined] | undefined,
    added: false,
    removed: false,
    zoom: 1,
    listeners: new Map<string, () => void>(),
  };
  class FakeMarker {
    constructor(options: SantaMarkerOptions) {
      record.options = options;
    }
    setLngLat(lngLat: [number, number]) {
      record.lngLat = lngLat;
      return this;
    }
    setRotation(rotation: number) {
      record.rotation = rotation;
      return this;
    }
    setOpacity(opacity?: string, covered?: string) {
      record.opacity = [opacity, covered];
      return this;
    }
    addTo() {
      record.added = true;
      return this;
    }
    remove() {
      record.removed = true;
      return this;
    }
  }
  const map: SantaMarkerMap = {
    getZoom: () => record.zoom,
    on: (type: string, listener: () => void) => {
      record.listeners.set(type, listener);
    },
    off: (type: string) => {
      record.listeners.delete(type);
    },
  };
  return { record, map, Marker: FakeMarker };
}

describe('createSantaMarker', () => {
  it('aligns the picture to the map, hides it behind the globe and lets clicks through', () => {
    const { record, map, Marker } = fakes();
    createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    expect(record.options).toMatchObject({
      rotationAlignment: 'map',
      pitchAlignment: 'map',
      opacityWhenCovered: '0',
      subpixelPositioning: true,
    });
    const element = record.options?.element as HTMLElement;
    expect(element.style.pointerEvents).toBe('none');
    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(shown(element)?.getAttribute('src')).toBe('/icons/sleigh.svg');
  });

  it('loads both pictures up front, so a gift-bringer switch never shows an empty marker', () => {
    const { record, map, Marker } = fakes();
    createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    const element = record.options?.element as HTMLElement;
    expect([...element.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([
      '/icons/sleigh.svg',
      '/icons/jezisek.svg',
    ]);
  });

  it('is not on the map until it has a position', () => {
    const { record, map, Marker } = fakes();
    const marker = createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    expect(record.added).toBe(false);
    marker.update(feature(10, 20, 90, 1));
    expect(record.added).toBe(true);
  });

  it('moves, turns and dims with each update, keeping the globe occlusion', () => {
    const { record, map, Marker } = fakes();
    const marker = createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    marker.update(feature(10, 20, 135, 0));
    expect(record.lngLat).toEqual([10, 20]);
    expect(record.rotation).toBe(135);
    expect(record.opacity).toEqual(['0.75', '0']);
  });

  it('turns the marker only when the heading changed (each turn re-places it)', () => {
    const { record, map, Marker } = fakes();
    const marker = createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    marker.update(feature(10, 20, 135, 1));
    record.rotation = undefined;
    marker.update(feature(11, 20, 135, 1));
    expect(record.rotation).toBeUndefined();
    marker.update(feature(12, 20, 136, 1));
    expect(record.rotation).toBe(136);
  });

  it('follows the zoom with its size', () => {
    const { record, map, Marker } = fakes();
    createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    const images = [...(record.options?.element as HTMLElement).querySelectorAll('img')];
    for (const image of images) expect(image.style.width).toBe(`${String(santaMarkerSize(1))}px`);
    record.zoom = 6;
    record.listeners.get('zoom')?.();
    for (const image of images) {
      expect(image.style.width).toBe(`${String(santaMarkerSize(6))}px`);
      expect(image.style.height).toBe(image.style.width);
    }
  });

  it('switches picture with the gift-bringer and hides when asked', () => {
    const { record, map, Marker } = fakes();
    const marker = createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    const element = record.options?.element as HTMLElement;
    marker.setBringer('jezisek');
    expect(shown(element)?.getAttribute('src')).toBe('/icons/jezisek.svg');
    marker.setBringer('santa');
    expect(shown(element)?.getAttribute('src')).toBe('/icons/sleigh.svg');
    marker.setVisible(false);
    expect(element.style.display).toBe('none');
    marker.setVisible(true);
    expect(element.style.display).toBe('');
  });

  it('leaves the map and stops listening when removed', () => {
    const { record, map, Marker } = fakes();
    const marker = createSantaMarker({ Marker, map, bringer: 'santa', baseUrl: '/' });
    marker.update(feature(0, 0, 0, 1));
    marker.remove();
    expect(record.removed).toBe(true);
    expect(record.listeners.has('zoom')).toBe(false);
  });
});
