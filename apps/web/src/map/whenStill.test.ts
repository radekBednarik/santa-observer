import { describe, expect, it, vi } from 'vitest';
import { whenStill } from './whenStill.ts';

function fakeMap(moving: boolean) {
  const listeners = new Set<() => void>();
  return {
    moving,
    listeners,
    isMoving() {
      return this.moving;
    },
    on(_type: 'moveend', listener: () => void) {
      listeners.add(listener);
    },
    off(_type: 'moveend', listener: () => void) {
      listeners.delete(listener);
    },
    moveend() {
      for (const listener of [...listeners]) listener();
    },
  };
}

describe('whenStill', () => {
  it('acts at once on a still map', () => {
    const map = fakeMap(false);
    const act = vi.fn();
    whenStill(map, act);
    expect(act).toHaveBeenCalledTimes(1);
    expect(map.listeners.size).toBe(0);
  });

  it('waits for the end of a gesture, past the moves following makes during it', () => {
    const map = fakeMap(true);
    const act = vi.fn();
    whenStill(map, act);
    // Our own jumpTo while the fingers rest ends a move, not the gesture.
    map.moveend();
    expect(act).not.toHaveBeenCalled();
    map.moving = false;
    map.moveend();
    map.moveend();
    expect(act).toHaveBeenCalledTimes(1);
    expect(map.listeners.size).toBe(0);
  });

  it('does nothing once cancelled', () => {
    const map = fakeMap(true);
    const act = vi.fn();
    whenStill(map, act)();
    map.moving = false;
    map.moveend();
    expect(act).not.toHaveBeenCalled();
    expect(map.listeners.size).toBe(0);
  });
});
