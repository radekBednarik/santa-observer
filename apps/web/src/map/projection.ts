// 2D/3D switch on the single map (plan.md Key Design Decision 1, FR-011, FR-015).
import type { View } from '@santa/core';
import { SKY_COLOR } from './style.ts';

export interface ProjectionMap {
  setProjection(projection: { type: 'mercator' | 'globe' }): unknown;
  setSky(sky: Record<string, unknown> | undefined): unknown;
  setPitch(pitch: number): unknown;
  setBearing(bearing: number): unknown;
}

/** Night sky with a soft atmosphere halo, shown around the globe only. */
const GLOBE_SKY = {
  'sky-color': SKY_COLOR,
  'horizon-color': '#1b3a6b',
  'fog-color': SKY_COLOR,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
};

/** Low quality (T074): the same night sky without the atmosphere halo. */
const GLOBE_SKY_FLAT = { ...GLOBE_SKY, 'atmosphere-blend': 0 };

/**
 * Apply a view. Returns the view actually shown: if the globe cannot be enabled the map stays in
 * (or returns to) mercator and `onGlobeFailure` is called.
 */
export function applyView(
  map: ProjectionMap,
  view: View,
  onGlobeFailure: (error: unknown) => void,
  options: { atmosphere?: boolean; resetCamera?: boolean } = {},
): View {
  // A view switch starts flat and north-up (specs/003 FR-007, specs/005 FR-013): Follow Santa
  // tilts the globe again itself. Quality changes re-apply the view without touching the camera.
  const flatten = () => {
    if (!options.resetCamera) return;
    map.setPitch(0);
    map.setBearing(0);
  };
  if (view === '3d') {
    try {
      map.setProjection({ type: 'globe' });
      map.setSky(options.atmosphere === false ? GLOBE_SKY_FLAT : GLOBE_SKY);
      flatten();
      return '3d';
    } catch (error) {
      onGlobeFailure(error);
      // Falling back to 2D is a view switch too, even on a quality-only re-apply (FR-014).
      map.setProjection({ type: 'mercator' });
      map.setSky(undefined);
      map.setPitch(0);
      map.setBearing(0);
      return '2d';
    }
  }
  map.setProjection({ type: 'mercator' });
  map.setSky(undefined);
  flatten();
  return '2d';
}
