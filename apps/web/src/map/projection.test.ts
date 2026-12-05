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

  it('falls back to mercator and reports when the globe cannot be enabled (FR-015)', () => {
    const env = fakeMap(true);
    const onFailure = vi.fn();
    expect(applyView(env.map, '3d', onFailure)).toBe('2d');
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(env.calls).toEqual(['projection:mercator', 'sky:off']);
  });
});
