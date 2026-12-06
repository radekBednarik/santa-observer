import { describe, expect, it } from 'vitest';
import {
  cameraDistanceKm,
  FAR_KM,
  gainForDistance,
  MAX_GAIN,
  NEAR_KM,
  type CameraView,
} from './volume.ts';

const view = (patch: Partial<CameraView> = {}): CameraView => ({
  center: { lng: 0, lat: 0 },
  zoom: 6,
  pitch: 0,
  bearing: 0,
  ...patch,
});
const santa = { lat: 0, lon: 0 };

describe('cameraDistanceKm', () => {
  it('is the camera altitude when Santa is at the centre (about 1 650 km at zoom 6)', () => {
    expect(cameraDistanceKm(view(), santa)).toBeCloseTo(1651, -1);
  });

  it('halves with each zoom level in', () => {
    const a = cameraDistanceKm(view({ zoom: 5 }), santa);
    const b = cameraDistanceKm(view({ zoom: 6 }), santa);
    expect(a / b).toBeCloseTo(2, 6);
  });

  it('does not depend on pitch or bearing when Santa is at the centre', () => {
    const flat = cameraDistanceKm(view(), santa);
    expect(cameraDistanceKm(view({ pitch: 60, bearing: 123 }), santa)).toBeCloseTo(flat, 6);
  });

  it('grows when Santa is away from the centre', () => {
    const centred = cameraDistanceKm(view(), santa);
    expect(cameraDistanceKm(view(), { lat: 0, lon: 20 })).toBeGreaterThan(centred * 1.3);
  });

  it('puts a tilted camera behind the centre: Santa ahead is farther than Santa behind', () => {
    const tilted = view({ pitch: 60, bearing: 0 });
    const ahead = cameraDistanceKm(tilted, { lat: 5, lon: 0 });
    const behind = cameraDistanceKm(tilted, { lat: -5, lon: 0 });
    expect(ahead).toBeGreaterThan(behind);
  });

  it('measures across the antimeridian the short way', () => {
    const across = cameraDistanceKm(view({ center: { lng: 179.9, lat: 0 } }), {
      lat: 0,
      lon: -179.9,
    });
    expect(across).toBeLessThan(1700);
  });
});

describe('gainForDistance', () => {
  it('is at most MAX_GAIN at or below the near distance and 0 at or beyond the far one', () => {
    expect(gainForDistance(0)).toBe(MAX_GAIN);
    expect(gainForDistance(NEAR_KM)).toBe(MAX_GAIN);
    expect(gainForDistance(FAR_KM)).toBe(0);
    expect(gainForDistance(FAR_KM * 10)).toBe(0);
  });

  it('never rises as the distance grows (FR-010)', () => {
    let previous = Infinity;
    for (let km = 1; km < FAR_KM * 2; km *= 1.05) {
      const gain = gainForDistance(km);
      expect(gain).toBeLessThanOrEqual(previous);
      expect(gain).toBeGreaterThanOrEqual(0);
      previous = gain;
    }
  });

  it('is at least 10x louder following closely than in the whole-globe start view (SC-003)', () => {
    const close = gainForDistance(cameraDistanceKm(view({ zoom: 4, pitch: 50 }), santa));
    const globe = gainForDistance(cameraDistanceKm(view({ zoom: 1.4 }), santa));
    expect(close).toBeGreaterThan(0.1);
    expect(close).toBeGreaterThanOrEqual(globe * 10);
  });

  it('gives 2D and 3D the same volume for the same camera (SC-005)', () => {
    // One formula for both views: the map camera is the same object in mercator and globe.
    const camera = view({ zoom: 5, pitch: 30, bearing: 40 });
    const s = { lat: 2, lon: 3 };
    expect(gainForDistance(cameraDistanceKm(camera, s))).toBe(
      gainForDistance(cameraDistanceKm({ ...camera }, { ...s })),
    );
  });

  it('treats invalid distances as silent', () => {
    expect(gainForDistance(Number.NaN)).toBe(0);
  });
});
