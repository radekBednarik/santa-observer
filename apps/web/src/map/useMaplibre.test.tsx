import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { useMaplibre } from './useMaplibre.ts';

type Listener = (event: { error?: unknown }) => void;

// A fake MapLibre whose resource request fails right after construction (as an aborted request
// does in WebKit), before any React effect of the caller has run.
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    private readonly listeners = new Map<string, Set<Listener>>();
    constructor() {
      queueMicrotask(() => {
        for (const listener of this.listeners.get('error') ?? []) {
          listener({ error: new Error('TileJSON aborted') });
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

describe('useMaplibre', () => {
  it('reports a resource failure that happens right after the map is created', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const container = { current: document.createElement('div') };
    const { result } = renderHook(() => useMaplibre(container, DEFAULT_CONFIG));
    await waitFor(() => {
      expect(result.current.resourceFailed).toBe(true);
    });
    expect(result.current.map).not.toBeNull();
    warn.mockRestore();
  });
});
