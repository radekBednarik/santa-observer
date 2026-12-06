import { describe, expect, it, vi } from 'vitest';
import { bindMapErrorNotice, classifyMapError, type ErrorEventMap } from './mapErrors.ts';
import { BASEMAP_SOURCE, SATELLITE_SOURCE } from './style.ts';

function fakeMap() {
  let handler: ((e: { error?: unknown; sourceId?: string }) => void) | undefined;
  const map: ErrorEventMap = {
    on: (_type, h) => (handler = h),
    off: () => (handler = undefined),
  };
  return {
    map,
    fire: (e: { error?: unknown; sourceId?: string }) => handler?.(e),
    bound: () => !!handler,
  };
}

describe('classifyMapError (specs/004 research R6)', () => {
  it('attributes satellite tile failures to the imagery', () => {
    expect(classifyMapError({ error: new Error('x'), sourceId: SATELLITE_SOURCE })).toBe('imagery');
  });

  it('attributes everything else (vector tiles, glyphs, style) to the map', () => {
    expect(classifyMapError({ error: new Error('x'), sourceId: BASEMAP_SOURCE })).toBe('map');
    expect(classifyMapError({ error: new Error('glyphs') })).toBe('map');
  });
});

describe('bindMapErrorNotice', () => {
  it('notifies once per kind however many resources fail, and unbinds', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { map, fire, bound } = fakeMap();
    const notify = vi.fn();
    const unbind = bindMapErrorNotice(map, notify);
    fire({ error: new Error('tile 500'), sourceId: BASEMAP_SOURCE });
    fire({ error: new Error('tile 500 again'), sourceId: BASEMAP_SOURCE });
    fire({ error: new Error('imagery tile'), sourceId: SATELLITE_SOURCE });
    fire({ error: new Error('imagery tile again'), sourceId: SATELLITE_SOURCE });
    fire({ error: new Error('glyphs') });
    expect(notify.mock.calls).toEqual([['map'], ['imagery']]);
    unbind();
    expect(bound()).toBe(false);
    warn.mockRestore();
  });

  it('an imagery failure does not use up the map notice (FR-012: separate notices)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { map, fire } = fakeMap();
    const notify = vi.fn();
    bindMapErrorNotice(map, notify);
    fire({ error: new Error('imagery'), sourceId: SATELLITE_SOURCE });
    fire({ error: new Error('vector'), sourceId: BASEMAP_SOURCE });
    expect(notify.mock.calls).toEqual([['imagery'], ['map']]);
    warn.mockRestore();
  });
});
