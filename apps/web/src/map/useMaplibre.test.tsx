import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { useMaplibre } from './useMaplibre.ts';

type Listener = (event: { error?: unknown; sourceId?: string }) => void;

// A fake MapLibre whose resource request fails right after construction (as an aborted request
// does in WebKit), before any React effect of the caller has run.
// Later maps (after a config change) load fine and report style.load.
let mapsCreated = 0;
/** Source id of the first map's failure (undefined: a basemap resource such as the TileJSON). */
let firstErrorSourceId: string | undefined;
const created: {
  options: Record<string, unknown>;
  rotation: string[];
  /** Fire a map event, as MapLibre would. */
  emit: (type: string) => void;
}[] = [];
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    private readonly listeners = new Map<string, Set<Listener>>();
    private readonly record = {
      options: {} as Record<string, unknown>,
      rotation: [] as string[],
      emit: (type: string) => {
        for (const listener of [...(this.listeners.get(type) ?? [])]) listener({});
      },
    };
    touchZoomRotate = {
      disableRotation: () => this.record.rotation.push('touch'),
    };
    keyboard = {
      disableRotation: () => this.record.rotation.push('keyboard'),
    };
    constructor(options: Record<string, unknown>) {
      this.record.options = options;
      created.push(this.record);
      const first = mapsCreated === 0;
      mapsCreated++;
      queueMicrotask(() => {
        const type = first ? 'error' : 'style.load';
        for (const listener of this.listeners.get(type) ?? []) {
          listener({
            error: new Error('TileJSON aborted'),
            ...(first && firstErrorSourceId ? { sourceId: firstErrorSourceId } : {}),
          });
        }
      });
    }
    on(type: string, listener: Listener) {
      const set = this.listeners.get(type) ?? new Set();
      set.add(listener);
      this.listeners.set(type, set);
    }
    off(type: string, listener: Listener) {
      this.listeners.get(type)?.delete(listener);
    }
    once(type: string, listener: Listener) {
      this.on(type, listener);
    }
    remove() {}
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  firstErrorSourceId = undefined;
});

describe('useMaplibre', () => {
  it('reports a resource failure that happens right after the map is created', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mapsCreated = 0;
    const container = { current: document.createElement('div') };
    const { result } = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
    await waitFor(() => {
      expect(result.current.resourceFailed).toBe(true);
    });
    expect(result.current.map).not.toBeNull();
  });

  it('reports a satellite imagery failure separately from basemap failures (specs/004 FR-012)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mapsCreated = 0;
    firstErrorSourceId = 'satellite';
    const container = { current: document.createElement('div') };
    const { result } = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
    await waitFor(() => {
      expect(result.current.imageryFailed).toBe(true);
    });
    expect(result.current.resourceFailed).toBe(false);
  });

  it('starts a new map clean after a config change', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mapsCreated = 0;
    const container = { current: document.createElement('div') };
    const { result, rerender } = renderHook(({ config }) => useMaplibre(container, config), {
      initialProps: { config: DEFAULT_CONFIG },
    });
    await waitFor(() => {
      expect(result.current.resourceFailed).toBe(true);
    });
    const firstMap = result.current.map;
    rerender({ config: { ...DEFAULT_CONFIG } });
    await waitFor(() => {
      expect(result.current.styleReady).toBe(true);
    });
    expect(result.current.resourceFailed).toBe(false);
    expect(result.current.map).not.toBe(firstMap);
  });

  it('turns rotation off for every input, keeping the map north-up (FR-010)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    created.length = 0;
    const container = { current: document.createElement('div') };
    const { result } = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
    await waitFor(() => {
      expect(result.current.map).not.toBeNull();
    });
    const map = created.at(-1);
    expect(map?.options).toMatchObject({ dragRotate: false, touchPitch: false });
    expect(map?.rotation.sort()).toEqual(['keyboard', 'touch']);
  });

  // specs/010: a lost WebGL context destroys the style; MapLibre rebuilds it on restore and fires
  // style.load again, which callers must see as a new style.
  describe('across a WebGL context loss (specs/010)', () => {
    const open = async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      mapsCreated = 1; // a map that loads fine
      created.length = 0;
      const container = { current: document.createElement('div') };
      const hook = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
      await waitFor(() => {
        expect(hook.result.current.styleReady).toBe(true);
      });
      const fake = created.at(-1);
      if (!fake) throw new Error('no map created');
      return { ...hook, fake };
    };

    it('counts the first style load', async () => {
      const { result } = await open();
      expect(result.current.styleGeneration).toBe(1);
    });

    it('reports the style unusable while the context is lost, keeping the map', async () => {
      const { result, fake } = await open();
      const map = result.current.map;
      act(() => {
        fake.emit('webglcontextlost');
      });
      expect(result.current.styleReady).toBe(false);
      expect(result.current.map).toBe(map);
    });

    it('reports the rebuilt style as a new generation', async () => {
      const { result, fake } = await open();
      act(() => {
        fake.emit('webglcontextlost');
      });
      act(() => {
        fake.emit('style.load');
      });
      expect(result.current.styleReady).toBe(true);
      expect(result.current.styleGeneration).toBe(2);
    });

    it('starts a new map at generation 0 until its style loads', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      mapsCreated = 0; // the first map fails and never loads its style
      const container = { current: document.createElement('div') };
      const { result } = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
      await waitFor(() => {
        expect(result.current.resourceFailed).toBe(true);
      });
      expect(result.current.styleGeneration).toBe(0);
    });
  });
});
