import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getJourneyState, parseRoute, departureUtc } from '@santa/core';
import { createFollowController, type FollowMap } from './follow.ts';
import { MERCATOR_MAX_LAT } from './layers.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const state = getJourneyState(route, 2026, departureUtc(route, 2026) + 5 * 3_600_000);

function setup(initiallyFollowing = true) {
  let following = initiallyFollowing;
  const jumps: [number, number][] = [];
  const listeners = new Map<string, Set<(e: { originalEvent?: unknown }) => void>>();
  const map: FollowMap = {
    jumpTo: ({ center }) => jumps.push(center),
    on: (type, listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    off: (type, listener) => listeners.get(type)?.delete(listener),
  };
  const emit = (type: string, event: { originalEvent?: unknown }) => {
    for (const l of listeners.get(type) ?? []) l(event);
  };
  const pointerTarget = new EventTarget();
  const releaseTarget = new EventTarget();
  const controller = createFollowController({
    map,
    pointerTarget,
    releaseTarget,
    isFollowing: () => following,
    stopFollowing: () => {
      following = false;
    },
    projection: () => 'mercator',
  });
  return {
    controller,
    jumps,
    emit,
    following: () => following,
    listeners,
    pointer: (type: string, target: 'map' | 'window' = 'map') => {
      (target === 'map' ? pointerTarget : releaseTarget).dispatchEvent(new Event(type));
    },
  };
}

describe('createFollowController', () => {
  it('centres the map on Santa every frame while following', () => {
    const env = setup();
    env.controller.update(state);
    env.controller.update(state);
    expect(env.jumps).toEqual([
      [state.position.lon, state.position.lat],
      [state.position.lon, state.position.lat],
    ]);
  });

  it('does not move the camera when not following', () => {
    const env = setup(false);
    env.controller.update(state);
    expect(env.jumps).toEqual([]);
  });

  it('clamps the centre to the Web Mercator limit near the pole', () => {
    const env = setup();
    env.controller.update({ ...state, position: { lat: 90, lon: 0 } });
    expect(env.jumps).toEqual([[0, MERCATOR_MAX_LAT]]);
  });

  it.each(['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'])(
    'stops following on a user %s',
    (type) => {
      const env = setup();
      env.emit(type, { originalEvent: new Event('pointerdown') });
      expect(env.following()).toBe(false);
    },
  );

  it('keeps following on programmatic camera moves (no originalEvent)', () => {
    const env = setup();
    env.emit('zoomstart', {});
    expect(env.following()).toBe(true);
  });

  it('pauses re-centring while a pointer is down so a drag can start', () => {
    const env = setup();
    env.pointer('pointerdown');
    env.controller.update(state);
    expect(env.jumps).toEqual([]);
    env.pointer('pointerup', 'window'); // a click: follow resumes
    env.controller.update(state);
    expect(env.jumps).toHaveLength(1);
    expect(env.following()).toBe(true);
  });

  it('removes its listeners on dispose', () => {
    const env = setup();
    env.controller.dispose();
    expect([...env.listeners.values()].every((set) => set.size === 0)).toBe(true);
    env.pointer('pointerdown');
    env.controller.update(state);
    expect(env.jumps).toHaveLength(1); // pointerdown no longer pauses after dispose
  });
});
