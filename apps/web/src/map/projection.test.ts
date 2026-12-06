import { describe, expect, it, vi } from 'vitest';
import { applyView, type ProjectionMap } from './projection.ts';

function fakeMap(globeFails = false) {
  const calls: string[] = [];
  const map: ProjectionMap = {
    setProjection: ({ type }) => {
      if (type === 'globe' && globeFails) throw new Error('globe not supported');
      calls.push(`projection:${type}`);
    },
    setSky: (sky) => {
      calls.push(sky ? 'sky:on' : 'sky:off');
    },
    setPitch: (pitch) => {
      calls.push(`pitch:${String(pitch)}`);
    },
    setBearing: (bearing) => {
      calls.push(`bearing:${String(bearing)}`);
    },
  };
  return { map, calls };
}

describe('applyView', () => {
  it('shows the globe with a sky for 3D', () => {
    const env = fakeMap();
    expect(applyView(env.map, '3d', vi.fn())).toBe('3d');
    expect(env.calls).toEqual(['projection:globe', 'sky:on']);
  });

  it('shows flat mercator without a sky for 2D', () => {
    const env = fakeMap();
    expect(applyView(env.map, '2d', vi.fn())).toBe('2d');
    expect(env.calls).toEqual(['projection:mercator', 'sky:off']);
  });

  it('flattens the camera and turns north up on a view switch (specs/003 FR-007, specs/005 FR-013)', () => {
    for (const view of ['2d', '3d'] as const) {
      const env = fakeMap();
      applyView(env.map, view, vi.fn(), { resetCamera: true });
      expect(env.calls.slice(-2)).toEqual(['pitch:0', 'bearing:0']);
    }
  });

  it('flattens and turns north up when the globe fails, even without a view switch', () => {
    const env = fakeMap(true);
    expect(applyView(env.map, '3d', vi.fn(), { atmosphere: false })).toBe('2d');
    expect(env.calls).toEqual(['projection:mercator', 'sky:off', 'pitch:0', 'bearing:0']);
  });

  it('keeps the tilt when only the quality changes', () => {
    const env = fakeMap();
    applyView(env.map, '3d', vi.fn(), { atmosphere: false });
    expect(env.calls.some((c) => c.startsWith('pitch') || c.startsWith('bearing'))).toBe(false);
  });

  it('turns the atmosphere halo off in low quality (T074)', () => {
    const skies: Record<string, unknown>[] = [];
    const map: ProjectionMap = {
      setPitch: vi.fn(),
      setBearing: vi.fn(),
      setProjection: vi.fn(),
      setSky: (sky) => {
        if (sky) skies.push(sky);
      },
    };
    applyView(map, '3d', vi.fn(), { atmosphere: false });
    applyView(map, '3d', vi.fn());
    expect(skies[0]?.['atmosphere-blend']).toBe(0);
    expect(skies[1]?.['atmosphere-blend']).not.toBe(0);
  });

  it('falls back to mercator and reports when the globe cannot be enabled (FR-015)', () => {
    const env = fakeMap(true);
    const onFailure = vi.fn();
    expect(applyView(env.map, '3d', onFailure)).toBe('2d');
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(env.calls).toEqual(['projection:mercator', 'sky:off', 'pitch:0', 'bearing:0']);
  });
});
