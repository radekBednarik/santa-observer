import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getJourneyState, parseRoute, departureUtc } from '@santa/core';
import { createFollowController, HOME_VIEW_CENTER, type FollowMap } from './follow.ts';
import { SANTA_MARKER_MAX_LAT } from './layers.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const state = getJourneyState(route, 2026, departureUtc(route, 2026) + 5 * 3_600_000);

function setup(initiallyFollowing = true, projection: 'mercator' | 'globe' = 'mercator') {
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
  const interactionTarget = new EventTarget();
  const controller = createFollowController({
    map,
    interactionTarget,
    isFollowing: () => following,
    stopFollowing: () => {
      following = false;
    },
    projection: () => projection,
  });
  return {
    controller,
    jumps,
    emit,
    following: () => following,
    listeners,
    domEvent: (type: string) => {
      interactionTarget.dispatchEvent(new Event(type));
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

  it('keeps the 2D centre on Santa’s marker near the pole while flying', () => {
    const env = setup();
    env.controller.update({ ...state, position: { lat: 89, lon: 0 } });
    expect(env.jumps).toEqual([[0, SANTA_MARKER_MAX_LAT]]);
  });

  it.each(['pre-departure', 'returned'] as const)(
    'uses the home view in 2D while Santa is at home (%s)',
    (phase) => {
      const env = setup();
      env.controller.update({ ...state, phase, position: { lat: 90, lon: 0 } });
      expect(env.jumps).toEqual([HOME_VIEW_CENTER]);
    },
  );

  it('centres on the pole itself on the globe while Santa is at home', () => {
    const env = setup(true, 'globe');
    env.controller.update({ ...state, phase: 'pre-departure', position: { lat: 90, lon: 0 } });
    expect(env.jumps).toEqual([[0, 90]]);
  });

  it('centres on the true latitude near the pole on the globe (no Mercator clamp)', () => {
    const env = setup(true, 'globe');
    env.controller.update({ ...state, position: { lat: 89.5, lon: 10 } });
    expect(env.jumps).toEqual([[10, 89.5]]);
  });

  it.each(['movestart', 'dragstart', 'zoomstart', 'rotatestart', 'pitchstart'])(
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

  it('stops following on mouse-wheel input (single notches emit no originalEvent)', () => {
    const env = setup();
    env.domEvent('wheel');
    expect(env.following()).toBe(false);
  });

  it('keeps following on a plain pointer press (e.g. clicking a stop)', () => {
    const env = setup();
    env.domEvent('pointerdown');
    env.controller.update(state);
    expect(env.following()).toBe(true);
    expect(env.jumps).toHaveLength(1);
  });

  it('removes its listeners on dispose', () => {
    const env = setup();
    env.controller.dispose();
    expect([...env.listeners.values()].every((set) => set.size === 0)).toBe(true);
    env.domEvent('wheel');
    expect(env.following()).toBe(true); // wheel listener removed
  });
});
