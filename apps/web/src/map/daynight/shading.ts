// How strongly day and night are drawn (specs/015 research R5, R11). Two shading layers form a
// sandwich: `base` under the borders (darkening, the night map's day lift, city lights) and `top`
// above the labels (darkening only), so labels and borders dim less than the ground under them.
import type { Basemap } from '@santa/core';
import type { Quality } from '../quality.ts';

export type ShadingRole = 'base' | 'top';
type Rgb = readonly [number, number, number];

export interface ShadingPlan {
  /** Darkening of the base layer at full night (alpha of the night colour). */
  readonly baseNightAlpha: number;
  /** Darkening of the top layer at full night; ≤ 0.45 keeps labels at ≥ 55% (FR-015). */
  readonly topNightAlpha: number;
  /** Alpha of the day-side lift colour at full day (night map only, FR-006). */
  readonly dayLift: number;
  readonly dayLiftColor: Rgb;
  /** Dark blue tint of the night side. */
  readonly nightColor: Rgb;
  /** City lights on the night side: high quality only (FR-007, FR-008). */
  readonly cityLights: boolean;
  /** Additive strength of the city lights at full night. */
  readonly cityLightsStrength: number;
}

const NIGHT_COLOR: Rgb = [0.02, 0.04, 0.12];
/** #5a7fb8: a moonlit blue a little lighter than the night map's ocean and land. */
const DAY_LIFT_COLOR: Rgb = [0x5a / 255, 0x7f / 255, 0xb8 / 255];

export function shadingPlan(basemap: Basemap, quality: Quality): ShadingPlan {
  const satellite = basemap === 'satellite';
  return {
    // Full-night satellite imagery keeps (1 − 0.65)(1 − 0.4) = 21% of its brightness (Q2).
    baseNightAlpha: satellite ? 0.65 : 0.25,
    topNightAlpha: 0.4,
    dayLift: satellite ? 0 : 0.2,
    dayLiftColor: DAY_LIFT_COLOR,
    nightColor: NIGHT_COLOR,
    cityLights: quality === 'high',
    // The night map is already dark: the lights need less to stand out.
    cityLightsStrength: satellite ? 1.1 : 0.9,
  };
}

export interface LayerUniforms {
  readonly nightAlpha: number;
  readonly dayLift: number;
  readonly lightsStrength: number;
}

/**
 * Above zoom 6 one pixel of the city-lights image (about 10 km) becomes a blob: fade the lights to
 * half by zoom 9.
 */
function lightsZoomFactor(zoom: number): number {
  const t = Math.max(0, Math.min(1, (zoom - 6) / 3));
  return 1 - 0.5 * t;
}

/** The uniforms one shading layer draws with. */
export function layerUniforms(plan: ShadingPlan, role: ShadingRole, zoom: number): LayerUniforms {
  if (role === 'top') return { nightAlpha: plan.topNightAlpha, dayLift: 0, lightsStrength: 0 };
  return {
    nightAlpha: plan.baseNightAlpha,
    dayLift: plan.dayLift,
    lightsStrength: plan.cityLights ? plan.cityLightsStrength * lightsZoomFactor(zoom) : 0,
  };
}
