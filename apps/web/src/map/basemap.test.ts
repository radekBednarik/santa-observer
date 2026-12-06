import { describe, expect, it } from 'vitest';
import type { Basemap } from '@santa/core';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { applyBasemap, basemapPlan, imageryFadeMs, type BasemapMap } from './basemap.ts';
import { buildStyle, SATELLITE_LAYER } from './style.ts';

const style = buildStyle(DEFAULT_CONFIG);
const styleLayer = (id: string) => style.layers.find((layer) => layer.id === id);

/** A fake map that records the last layout/paint value per layer and property. */
function fakeMap(): BasemapMap & { state: Map<string, unknown> } {
  const state = new Map<string, unknown>();
  return {
    state,
    setLayoutProperty: (layer, name, value) => {
      state.set(`${layer}/layout/${name}`, value);
    },
    setPaintProperty: (layer, name, value) => {
      state.set(`${layer}/paint/${name}`, value);
    },
  };
}

describe('basemapPlan', () => {
  it('the night plan is exactly what the style starts with, so applying it changes nothing', () => {
    const plan = basemapPlan('night');
    for (const [id, { visibility, paint }] of Object.entries(plan)) {
      const layer = styleLayer(id);
      expect(layer, id).toBeDefined();
      expect(layer?.layout?.visibility ?? 'visible', id).toBe(visibility);
      for (const [name, value] of Object.entries(paint ?? {})) {
        expect(
          (layer?.paint as Record<string, unknown> | undefined)?.[name],
          `${id} ${name}`,
        ).toEqual(value);
      }
    }
  });

  it('satellite shows the imagery and hides the night water and parks (hybrid look)', () => {
    const plan = basemapPlan('satellite');
    expect(plan[SATELLITE_LAYER]?.visibility).toBe('visible');
    expect(plan.water?.visibility).toBe('none');
    expect(plan.park?.visibility).toBe('none');
    // Borders and labels stay on top of the imagery (FR-005).
    expect(plan['country-border']?.visibility).toBe('visible');
    expect(plan['country-label']?.visibility).toBe('visible');
    expect(plan['city-label']?.visibility).toBe('visible');
  });

  it('both plans set the same layers and paint properties, so each fully undoes the other', () => {
    const shape = (basemap: Basemap) =>
      Object.fromEntries(
        Object.entries(basemapPlan(basemap)).map(([id, entry]) => [
          id,
          Object.keys(entry.paint ?? {}).sort(),
        ]),
      );
    expect(shape('satellite')).toEqual(shape('night'));
  });
});

describe('applyBasemap', () => {
  it('applies every visibility and paint value of the plan', () => {
    const map = fakeMap();
    applyBasemap(map, 'satellite');
    expect(map.state.get(`${SATELLITE_LAYER}/layout/visibility`)).toBe('visible');
    expect(map.state.get('water/layout/visibility')).toBe('none');
    expect(map.state.get('country-border/paint/line-color')).toBe(
      basemapPlan('satellite')['country-border']?.paint?.['line-color'],
    );
  });

  it('leaves the last basemap applied when switched several times in a row', () => {
    const map = fakeMap();
    applyBasemap(map, 'satellite');
    applyBasemap(map, 'night');
    applyBasemap(map, 'satellite');
    applyBasemap(map, 'night');
    const fresh = fakeMap();
    applyBasemap(fresh, 'night');
    expect(map.state).toEqual(fresh.state);
  });
});

describe('imageryFadeMs (low quality adds no animation)', () => {
  it('fades new imagery tiles in only in high quality', () => {
    expect(imageryFadeMs('high')).toBe(300);
    expect(imageryFadeMs('low')).toBe(0);
  });
});
