import { describe, expect, it } from 'vitest';
import { layerUniforms, shadingPlan } from './shading.ts';

describe('shadingPlan (specs/015 data-model ShadingPlan, research R5)', () => {
  it('darkens satellite imagery to 15-25% of its day brightness at full night', () => {
    const plan = shadingPlan('satellite', 'high');
    expect(plan.baseNightAlpha).toBe(0.65);
    expect(plan.topNightAlpha).toBe(0.4);
    expect(plan.dayLift).toBe(0);
    const remaining = (1 - plan.baseNightAlpha) * (1 - plan.topNightAlpha);
    expect(remaining).toBeGreaterThanOrEqual(0.15);
    expect(remaining).toBeLessThanOrEqual(0.25);
  });

  it('lifts the day side of the night map and darkens its night side gently', () => {
    const plan = shadingPlan('night', 'high');
    expect(plan.baseNightAlpha).toBe(0.25);
    expect(plan.topNightAlpha).toBeLessThanOrEqual(0.4);
    expect(plan.dayLift).toBeGreaterThanOrEqual(0.15);
  });

  it.each(['night', 'satellite'] as const)(
    'keeps labels and borders at 55%% or more on the %s basemap (FR-015)',
    (basemap) => {
      for (const quality of ['high', 'low'] as const) {
        expect(shadingPlan(basemap, quality).topNightAlpha).toBeLessThanOrEqual(0.45);
      }
    },
  );

  it('shows city lights in high quality only (FR-007, FR-008)', () => {
    for (const basemap of ['night', 'satellite'] as const) {
      expect(shadingPlan(basemap, 'high').cityLights).toBe(true);
      expect(shadingPlan(basemap, 'low').cityLights).toBe(false);
      expect(shadingPlan(basemap, 'high').cityLightsStrength).toBeGreaterThan(0);
    }
  });

  it('keeps the shading itself in low quality', () => {
    expect(shadingPlan('satellite', 'low').baseNightAlpha).toBe(0.65);
    expect(shadingPlan('night', 'low').dayLift).toBe(shadingPlan('night', 'high').dayLift);
  });
});

describe('layerUniforms', () => {
  it('gives the base layer the darkening, the day lift and the city lights', () => {
    const plan = shadingPlan('night', 'high');
    const base = layerUniforms(plan, 'base', 3);
    expect(base.nightAlpha).toBe(plan.baseNightAlpha);
    expect(base.dayLift).toBe(plan.dayLift);
    expect(base.lightsStrength).toBe(plan.cityLightsStrength);
  });

  it('gives the top layer the darkening only', () => {
    const plan = shadingPlan('night', 'high');
    const top = layerUniforms(plan, 'top', 3);
    expect(top.nightAlpha).toBe(plan.topNightAlpha);
    expect(top.dayLift).toBe(0);
    expect(top.lightsStrength).toBe(0);
  });

  it('switches the city lights off without a texture and softens them when zoomed in', () => {
    const plan = shadingPlan('satellite', 'high');
    expect(layerUniforms({ ...plan, cityLights: false }, 'base', 3).lightsStrength).toBe(0);
    const far = layerUniforms(plan, 'base', 4).lightsStrength;
    const near = layerUniforms(plan, 'base', 9).lightsStrength;
    expect(near).toBeLessThan(far);
    expect(near).toBeGreaterThan(0);
  });
});
