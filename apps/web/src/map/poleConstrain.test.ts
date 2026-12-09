import { describe, expect, it } from 'vitest';
import { POLE_FREE_MAX_ZOOM, poleConstrain } from './poleConstrain.ts';

describe('poleConstrain (specs/014: zoom into the North Pole home)', () => {
  it('lets the globe camera centre on the pole at any home zoom', () => {
    for (const zoom of [4, 7, POLE_FREE_MAX_ZOOM]) {
      const c = poleConstrain(0, 90, zoom, 0, 22);
      expect(c.lat).toBe(90);
      expect(c.zoom).toBe(zoom);
    }
  });

  it('stops zooming in near a pole before the globe turns flat', () => {
    expect(poleConstrain(0, 90, POLE_FREE_MAX_ZOOM + 3, 0, 22)).toEqual({
      lng: 0,
      lat: 90,
      zoom: POLE_FREE_MAX_ZOOM,
    });
    expect(poleConstrain(0, -89, POLE_FREE_MAX_ZOOM + 1, 0, 22).zoom).toBe(POLE_FREE_MAX_ZOOM);
    expect(poleConstrain(0, 80, POLE_FREE_MAX_ZOOM + 3, 0, 22).zoom).toBe(POLE_FREE_MAX_ZOOM + 3);
  });

  it('keeps the zoom limits, raised near the poles for the planet scale like MapLibre', () => {
    expect(poleConstrain(10, 50, 30, 0, 22).zoom).toBe(22);
    expect(poleConstrain(10, 0, -3, 0, 22).zoom).toBe(0);
    const atPole = poleConstrain(0, 90, 0, 0, 22).zoom;
    expect(atPole).toBeCloseTo(Math.log2(1 / Math.cos((85.051129 * Math.PI) / 180)), 6);
  });

  it('passes ordinary centres through unchanged', () => {
    expect(poleConstrain(14.4, 50.1, 5, 0, 22)).toEqual({ lng: 14.4, lat: 50.1, zoom: 5 });
  });
});
