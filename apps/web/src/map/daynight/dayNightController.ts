// Wires day and night onto one map (specs/015): the two shading layers of the sandwich
// (research R5) and the daylight tick (R10) that refreshes the per-feature work. The pure parts
// (plan, tick bucket, gradient, lighting) are tested in their own modules.
import type { Map as MaplibreMap } from 'maplibre-gl';
import { sunPosition, type Basemap, type SunPosition } from '@santa/core';
import type { Quality } from '../quality.ts';
import { createDayNightLayer } from './dayNightLayer.ts';
import { shadingPlan, type ShadingPlan } from './shading.ts';
import { daylightBucket } from './tick.ts';

export const DAYNIGHT_BASE_LAYER = 'daynight-base';
export const DAYNIGHT_TOP_LAYER = 'daynight-top';
/** The base layer goes under the borders, so borders and labels are dimmed by the top one only. */
const BASE_BEFORE = 'country-border';

export interface DayNightController {
  /** Add both layers (again after a style rebuild); `topBefore` is the first journey layer. */
  add(topBefore: string): void;
  setPlan(basemap: Basemap, quality: Quality): void;
  /** Once per frame with the displayed instant: runs `onTick` when a new bucket starts. */
  frame(nowUtc: number, quality: Quality): void;
  /** Run `onTick` on the next frame (view, basemap, bringer or style change). */
  invalidate(): void;
}

export function createDayNightController(options: {
  map: MaplibreMap;
  nightLightsUrl: string;
  getNowUtc(): number | null;
  /** Per-feature refresh with the sun for the displayed instant. */
  onTick(sun: SunPosition): void;
}): DayNightController {
  const { map } = options;
  let plan: ShadingPlan = shadingPlan('night', 'high');
  let lastBucket: number | null = null;
  const layers = (['base', 'top'] as const).map((role) =>
    createDayNightLayer({
      id: role === 'base' ? DAYNIGHT_BASE_LAYER : DAYNIGHT_TOP_LAYER,
      role,
      getNowUtc: () => options.getNowUtc(),
      getPlan: () => plan,
      nightLightsUrl: options.nightLightsUrl,
    }),
  );
  const [base, top] = layers as [(typeof layers)[0], (typeof layers)[0]];

  return {
    add(topBefore) {
      if (!map.getLayer(DAYNIGHT_BASE_LAYER)) {
        map.addLayer(base, map.getLayer(BASE_BEFORE) ? BASE_BEFORE : undefined);
      }
      if (!map.getLayer(DAYNIGHT_TOP_LAYER)) {
        map.addLayer(top, map.getLayer(topBefore) ? topBefore : undefined);
      }
      lastBucket = null;
    },
    setPlan(basemap, quality) {
      plan = shadingPlan(basemap, quality);
      for (const layer of layers) layer.setPlan();
      lastBucket = null;
    },
    frame(nowUtc, quality) {
      const bucket = daylightBucket(nowUtc, quality);
      if (bucket === lastBucket) return;
      lastBucket = bucket;
      options.onTick(sunPosition(nowUtc));
    },
    invalidate() {
      lastBucket = null;
    },
  };
}
