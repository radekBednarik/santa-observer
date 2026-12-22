import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getJourneyState, parseRoute, departureUtc, refreshmentTimes } from '@santa/core';
import {
  createFollowController,
  FOLLOW_MIN_ZOOM_3D,
  FOLLOW_PITCH_3D,
  HOME_VIEW_CENTER,
  type HomeView,
  type CameraTransform,
  type FollowMap,
} from './follow.ts';
import { closeUpCenter, closeUpSizePx } from './closeUpScene.ts';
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

function setup(
  initiallyFollowing = true,
  projection: 'mercator' | 'globe' = 'mercator',
  zoom = 1.4,
  homeTarget?: () => HomeView | null,
) {
  let following = initiallyFollowing;
  let chasing = false;
  let handTurns = 0;
  let nowMs = 0;
  const jumps: [number, number][] = [];
  const cameras: Record<string, unknown>[] = [];
  const listeners = new Map<string, Set<(e: { originalEvent?: unknown }) => void>>();
  let bearing = 0;
  let pitch = 0;
  let moving = false;
  let transform: CameraTransform | null = null;
  const map: FollowMap = {
    setTransformCameraUpdate: (next) => {
      transform = next;
    },
    getZoom: () => zoom,
    isMoving: () => moving,
    getBearing: () => bearing,
    getPitch: () => pitch,
    getCanvas: () => ({ clientWidth: 1440, clientHeight: 900 }),
    jumpTo: (options) => {
      if (options.zoom !== undefined) zoom = options.zoom;
      if (options.bearing !== undefined) bearing = options.bearing;
      if (options.pitch !== undefined) pitch = options.pitch;
      jumps.push(options.center);
      cameras.push(options);
    },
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
    now: () => nowMs,
    isChasing: () => chasing,
    ...(homeTarget ? { homeTarget } : {}),
    onHandTurn: () => {
      handTurns += 1;
      chasing = false;
    },
  });
  return {
    controller,
    /** Advance the injected clock and run one frame. */
    frame: (dtMs: number, journey = state, nowUtc?: number) => {
      nowMs += dtMs;
      controller.update(journey, nowUtc);
    },
    camera: () => ({ bearing: map.getBearing(), pitch: map.getPitch() }),
    setChasing: (next: boolean) => {
      chasing = next;
    },
    chasing: () => chasing,
    handTurns: () => handTurns,
    /** Start of a MapLibre rotate gesture. */
    rotateStart: () => {
      emit('rotatestart', { originalEvent: new Event('mousedown') });
    },
    /** One step of a MapLibre rotate gesture, with its user event. */
    rotateBy: (deg: number) => {
      map.jumpTo({ center: [0, 0], bearing: map.getBearing() + deg });
      emit('rotate', { originalEvent: new Event('mousemove') });
    },
    /** The centre MapLibre draws for a movement frame that proposes `center`. */
    movementFrame: (center: [number, number] = [50, 50]): [number, number] => {
      const point = (lng: number, lat: number) => ({ lng, lat, wrap: () => point(lng, lat) });
      const next = { center: point(...center), zoom, bearing, pitch };
      const drawn = transform?.(next).center ?? next.center;
      return [drawn.lng, drawn.lat];
    },
    hasTransform: () => transform !== null,
    setMoving: (next: boolean) => {
      moving = next;
    },
    tiltTo: (deg: number) => {
      map.jumpTo({ center: [0, 0], pitch: deg });
    },
    turnBy: (deg: number) => {
      map.jumpTo({ center: [0, 0], bearing: map.getBearing() + deg });
    },
    jumps,
    zoom: () => zoom,
    wheel: () => {
      interactionTarget.dispatchEvent(new Event('wheel'));
    },
    cameras,
    setFollowing: (next: boolean) => {
      following = next;
    },
    setProjection: (next: 'mercator' | 'globe') => {
      projection = next;
    },
    emit,
    following: () => following,
    listeners,
    key: (key: string, more = {}) => {
      interactionTarget.dispatchEvent(Object.assign(new Event('keydown'), { key, ...more }));
    },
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

  it('follows the team on its home island on the globe while at home (specs/014)', () => {
    const env = setup(true, 'globe', 6, () => ({
      key: 'santa',
      center: [180, 88.5],
      bearing: 200,
    }));
    env.controller.update({ ...state, phase: 'pre-departure', position: { lat: 90, lon: 0 } });
    expect(env.jumps).toEqual([[180, 88.5]]);
    // It starts by facing the home's front; afterwards the visitor's bearing stays.
    expect(env.cameras[0]?.bearing).toBe(200);
    env.controller.update({ ...state, phase: 'pre-departure', position: { lat: 90, lon: 0 } });
    expect(env.cameras.at(-1)).not.toHaveProperty('bearing');
    // In flight, Santa himself again.
    env.controller.update({ ...state, position: { lat: 89.5, lon: 10 } });
    expect(env.jumps.at(-1)).toEqual([10, 89.5]);
  });

  it('frames the home from the front once it becomes known after following started', () => {
    let view: HomeView | null = null;
    const env = setup(true, 'globe', 6, () => view);
    const home = { ...state, phase: 'pre-departure' as const, position: { lat: 90, lon: 0 } };
    env.controller.update(home);
    expect(env.cameras[0]).not.toHaveProperty('bearing');
    view = { key: 'santa', center: [180, 88.5], bearing: 200 };
    env.controller.update(home);
    expect(env.cameras.at(-1)?.bearing).toBe(200);
    env.controller.update(home);
    expect(env.cameras.at(-1)).not.toHaveProperty('bearing');
    // Another home (the gift-bringer switched): framed from its front again.
    view = { key: 'jezisek', center: [35, 31], bearing: 120 };
    env.controller.update(home);
    expect(env.cameras.at(-1)?.bearing).toBe(120);
  });

  it('centres on the true latitude near the pole on the globe (no Mercator clamp)', () => {
    const env = setup(true, 'globe');
    env.controller.update({ ...state, position: { lat: 89.5, lon: 10 } });
    expect(env.jumps).toEqual([[10, 89.5]]);
  });

  it.each(['dragstart', 'rotatestart', 'pitchstart'])('stops following on a user %s', (type) => {
    const env = setup();
    env.emit(type, { originalEvent: new Event('pointerdown') });
    expect(env.following()).toBe(false);
  });

  it('stops following in 2D when an arrow key pans, before the map draws the pan', () => {
    const press = (key: string, more = {}) => {
      const env = setup();
      env.controller.update(state);
      env.key(key, more);
      return env;
    };
    const env = press('ArrowRight');
    expect(env.following()).toBe(false);
    expect(env.movementFrame([50, 50])).toEqual([50, 50]);
    // These do not pan the 2D map.
    expect(press('+').following()).toBe(true);
    expect(press('ArrowRight', { shiftKey: true }).following()).toBe(true);
    expect(press('ArrowRight', { ctrlKey: true }).following()).toBe(true);
  });

  it('keeps following on the globe when an arrow key orbits', () => {
    const env = setup(true, 'globe');
    env.key('ArrowRight');
    expect(env.following()).toBe(true);
  });

  it('stops following in 2D on a one-finger drag', () => {
    const env = setup();
    env.emit('dragstart', {
      originalEvent: Object.assign(new Event('touchmove'), { touches: [{}] }),
    });
    expect(env.following()).toBe(false);
  });

  it('keeps following on programmatic camera moves (no originalEvent)', () => {
    const env = setup();
    env.emit('zoomstart', {});
    expect(env.following()).toBe(true);
  });

  it('keeps following in 2D through every kind of zoom (specs/026 FR-005)', () => {
    const env = setup();
    env.domEvent('wheel');
    for (const type of ['movestart', 'zoomstart']) {
      env.emit(type, { originalEvent: new Event('wheel') });
      env.emit(type, { originalEvent: Object.assign(new Event('keydown'), { key: '+' }) });
    }
    // A pinch also moves the midpoint of the fingers.
    env.emit('dragstart', {
      originalEvent: Object.assign(new Event('touchmove'), { touches: [{}, {}] }),
    });
    expect(env.following()).toBe(true);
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
    expect(env.hasTransform()).toBe(false);
    env.key('ArrowRight');
    expect(env.following()).toBe(true); // key listener removed
  });
});

describe('follow tilt (specs/003 FR-007, FR-008, research R8)', () => {
  it('tilts the globe camera to 50 degrees while following', () => {
    const env = setup(true, 'globe');
    env.controller.update(state);
    expect(FOLLOW_PITCH_3D).toBe(50);
    expect(env.cameras[0]?.pitch).toBe(50);
  });

  it('keeps the 2D map flat while following', () => {
    const env = setup(true, 'mercator');
    env.controller.update(state);
    expect(env.cameras[0]?.pitch).toBe(0);
  });

  it('never turns the compass (north stays up)', () => {
    for (const projection of ['globe', 'mercator'] as const) {
      const env = setup(true, projection);
      env.controller.update(state);
      expect(env.cameras[0]).not.toHaveProperty('bearing');
    }
  });

  it('zooms the globe in to a close-up so the tilted team is visible', () => {
    const env = setup(true, 'globe', 1.4);
    env.controller.update(state);
    expect(FOLLOW_MIN_ZOOM_3D).toBe(4);
    expect(env.cameras[0]?.zoom).toBe(4);
  });

  it('keeps a closer zoom the visitor already has on the globe', () => {
    const env = setup(true, 'globe', 6);
    env.controller.update(state);
    expect(env.cameras[0]).not.toHaveProperty('zoom');
  });

  it('never changes the 2D zoom', () => {
    const env = setup(true, 'mercator', 1.4);
    env.controller.update(state);
    expect(env.cameras[0]).not.toHaveProperty('zoom');
  });

  it('leaves the tilt alone once following was switched off', () => {
    const env = setup(true, 'globe');
    env.controller.update(state);
    env.setFollowing(false);
    env.controller.update(state);
    expect(env.cameras).toHaveLength(1);
  });
});

describe('free camera while following on the globe (specs/005)', () => {
  it.each(['movestart', 'dragstart', 'zoomstart', 'rotatestart', 'pitchstart'])(
    'keeps following on a user %s (FR-004)',
    (type) => {
      const env = setup(true, 'globe');
      env.controller.update(state);
      env.emit(type, { originalEvent: new Event('pointerdown') });
      env.controller.update(state);
      expect(env.following()).toBe(true);
      expect(env.jumps).toHaveLength(2);
    },
  );

  it('keeps following on mouse-wheel input (FR-004)', () => {
    const env = setup(true, 'globe');
    env.domEvent('wheel');
    expect(env.following()).toBe(true);
  });

  it('tilts only when following starts, then keeps the visitor’s angle (FR-006)', () => {
    const env = setup(true, 'globe');
    env.controller.update(state);
    expect(env.cameras[0]?.pitch).toBe(FOLLOW_PITCH_3D);
    env.controller.update(state);
    env.controller.update(state);
    expect(env.cameras[1]).toEqual({ center: [state.position.lon, state.position.lat] });
    expect(env.cameras[2]).toEqual({ center: [state.position.lon, state.position.lat] });
  });

  it('applies the follow tilt and close-up again when following is turned back on', () => {
    const env = setup(true, 'globe', 1.4);
    env.controller.update(state);
    env.setFollowing(false);
    env.controller.update(state);
    env.setFollowing(true);
    env.controller.update(state);
    expect(env.cameras.at(-1)).toMatchObject({ pitch: FOLLOW_PITCH_3D });
  });

  it('applies the follow tilt again when the globe is entered while following', () => {
    const env = setup(true, 'mercator');
    env.controller.update(state);
    env.setProjection('globe');
    env.controller.update(state);
    expect(env.cameras.at(-1)).toMatchObject({ pitch: FOLLOW_PITCH_3D });
    env.controller.update(state);
    expect(env.cameras.at(-1)).not.toHaveProperty('pitch');
  });

  it('lets a running camera animation finish (keyboard zoom, double-click, Shift + arrows)', () => {
    const env = setup(true, 'globe');
    env.controller.update(state);
    env.setMoving(true);
    for (let i = 0; i < 4; i++) {
      env.movementFrame();
      env.controller.update(state);
    }
    expect(env.jumps).toHaveLength(1);
    env.setMoving(false);
    env.controller.update(state);
    expect(env.jumps).toHaveLength(2);
  });

  it('still applies the follow start during an animation', () => {
    const env = setup(false, 'globe');
    env.setMoving(true);
    env.setFollowing(true);
    env.controller.update(state);
    expect(env.cameras.at(-1)).toMatchObject({ pitch: FOLLOW_PITCH_3D });
  });

  it('lets the visitor zoom out below the close-up while following (Clarification 1)', () => {
    const env = setup(true, 'globe', 1.4);
    env.controller.update(state);
    expect(env.cameras.at(-1)?.zoom).toBe(FOLLOW_MIN_ZOOM_3D);
    env.emit('zoomstart', { originalEvent: new Event('touchstart') });
    env.controller.update(state);
    expect(env.cameras.at(-1)).not.toHaveProperty('zoom');
  });
});

describe('zoom relative to the gift-bringer (specs/026)', () => {
  const later = { ...state, position: { lon: state.position.lon + 1, lat: state.position.lat } };
  const at = (s: typeof state) => [s.position.lon, s.position.lat];

  it.each(['mercator', 'globe'] as const)(
    'keeps every movement frame on the gift-bringer, flight included (%s)',
    (projection) => {
      const env = setup(true, projection, 6);
      env.controller.update(state);
      env.setMoving(true);
      expect(env.movementFrame()).toEqual(at(state));
      env.controller.update(later);
      expect(env.movementFrame()).toEqual(at(later));
      // The running gesture or ease is not cut.
      expect(env.jumps).toHaveLength(1);
    },
  );

  it.each(['mercator', 'globe'] as const)(
    'leaves the camera alone when not following (%s)',
    (projection) => {
      const env = setup(true, projection, 6);
      env.controller.update(state);
      env.setFollowing(false);
      // At once, before the next follow frame.
      expect(env.movementFrame([50, 50])).toEqual([50, 50]);
      env.controller.update(state);
      expect(env.movementFrame([50, 50])).toEqual([50, 50]);
    },
  );

  it('keeps the 2D home view while zooming at home', () => {
    const env = setup();
    env.controller.update({ ...state, phase: 'pre-departure', position: { lat: 90, lon: 0 } });
    expect(env.movementFrame()).toEqual(HOME_VIEW_CENTER);
  });

  it.each(['mercator', 'globe'] as const)(
    'catches up while a gesture is held still, without cutting an ease (%s)',
    (projection) => {
      const env = setup(true, projection, 6);
      env.controller.update(state);
      env.setMoving(true);
      for (let i = 0; i < 4; i++) {
        env.movementFrame();
        env.controller.update(later);
      }
      expect(env.jumps).toHaveLength(1);
      // MapLibre draws no more movement frames, but still counts as moving (the wheel's end wait).
      env.controller.update(later);
      env.controller.update(later);
      expect(env.jumps.at(-1)).toEqual(at(later));
    },
  );
});

describe('2D after the 3D close-up (specs/003 SC-006)', () => {
  it('gives the 2D map back the zoom the close-up replaced', () => {
    const env = setup(true, 'globe', 1.4);
    env.controller.update(state);
    expect(env.cameras.at(-1)?.zoom).toBe(4);
    env.setProjection('mercator');
    env.controller.update(state);
    expect(env.cameras.at(-1)?.zoom).toBe(1.4);
    env.controller.update(state);
    expect(env.cameras.at(-1)).not.toHaveProperty('zoom');
  });

  it.each([
    [
      'a pinch',
      (env: ReturnType<typeof setup>) => {
        env.emit('zoomstart', { originalEvent: new Event('touchstart') });
      },
    ],
    [
      'the mouse wheel',
      (env: ReturnType<typeof setup>) => {
        env.domEvent('wheel');
      },
    ],
  ])(
    'leaves the zoom to the visitor after %s, even if following resumes in 2D',
    (_name, gesture) => {
      const env = setup(true, 'globe', 1.4);
      env.controller.update(state);
      gesture(env);
      // Following back on and 2D shown before the next frame: no stale zoom may be restored.
      env.setFollowing(true);
      env.setProjection('mercator');
      env.controller.update(state);
      expect(env.cameras.at(-1)).not.toHaveProperty('zoom');
    },
  );

  it('forgets the old zoom when following is switched off with the button', () => {
    const env = setup(true, 'globe', 1.4);
    env.controller.update(state);
    env.setFollowing(false);
    env.controller.update(state);
    env.setFollowing(true);
    env.setProjection('mercator');
    env.controller.update(state);
    expect(env.cameras.at(-1)).not.toHaveProperty('zoom');
  });
});

describe('compass reset while following (specs/005 FR-008, research R7)', () => {
  it('turns north up and back to the follow tilt smoothly, frame by frame', () => {
    const env = setup(true, 'globe');
    env.frame(16);
    env.turnBy(90);
    expect(env.controller.resetView()).toBe(true);
    env.frame(16);
    const first = env.camera();
    expect(first.bearing).toBeGreaterThan(0);
    expect(first.bearing).toBeLessThan(90);
    for (let i = 0; i < 200; i += 1) env.frame(16);
    expect(env.camera().bearing).toBeCloseTo(0, 6);
    expect(env.camera().pitch).toBeCloseTo(FOLLOW_PITCH_3D, 6);
  });

  it('brings the tilt back to the follow tilt', () => {
    const env = setup(true, 'globe');
    env.frame(16);
    env.tiltTo(10);
    expect(env.controller.resetView()).toBe(true);
    env.frame(16);
    expect(env.camera().pitch).toBeGreaterThan(10);
    expect(env.camera().pitch).toBeLessThan(FOLLOW_PITCH_3D);
    for (let i = 0; i < 200; i += 1) env.frame(16);
    expect(env.camera().pitch).toBeCloseTo(FOLLOW_PITCH_3D, 6);
  });

  it('stops resetting as soon as the visitor gestures', () => {
    const env = setup(true, 'globe');
    env.frame(16);
    env.turnBy(90);
    env.controller.resetView();
    env.frame(16);
    env.emit('rotatestart', { originalEvent: new Event('mousedown') });
    const held = env.camera().bearing;
    env.frame(16);
    env.frame(16);
    expect(env.camera().bearing).toBe(held);
  });

  it('declines when not following or in 2D, so the caller resets the camera itself', () => {
    expect(setup(false, 'globe').controller.resetView()).toBe(false);
    expect(setup(true, 'mercator').controller.resetView()).toBe(false);
  });
});

describe('"Behind Santa" chase view (specs/005 FR-010, FR-011)', () => {
  const flying = { ...state, headingDeg: 120 };

  it('turns the view smoothly towards Santa’s direction of travel', () => {
    const env = setup(true, 'globe');
    env.setChasing(true);
    env.frame(16, flying);
    env.frame(16, flying);
    const early = env.camera().bearing;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(120);
    for (let i = 0; i < 120; i += 1) env.frame(1000 / 60, flying);
    expect(Math.abs(env.camera().bearing - 120)).toBeLessThan(5);
  });

  it('does not jump after a long gap between frames (hidden tab)', () => {
    const env = setup(true, 'globe');
    env.setChasing(true);
    env.frame(16, flying);
    env.frame(10_000, flying);
    expect(env.camera().bearing).toBeLessThan(20);
  });

  it('keeps the last direction while Santa is at the North Pole', () => {
    for (const phase of ['pre-departure', 'returned'] as const) {
      const env = setup(true, 'globe');
      env.setChasing(true);
      env.frame(16);
      env.turnBy(30);
      for (let i = 0; i < 30; i += 1) env.frame(16, { ...flying, phase });
      expect(env.camera().bearing).toBe(30);
    }
  });

  it('leaves the bearing alone when not chasing (FR-006)', () => {
    const env = setup(true, 'globe');
    env.frame(16, flying);
    env.frame(16, flying);
    expect(env.camera().bearing).toBe(0);
  });

  it('has no effect in 2D (north stays up)', () => {
    const env = setup(true, 'mercator');
    env.setChasing(true);
    env.frame(16, flying);
    env.frame(16, flying);
    expect(env.cameras.every((c) => !('bearing' in c))).toBe(true);
  });

  it('ends on a deliberate hand turn, keeping following on', () => {
    const env = setup(true, 'globe');
    env.setChasing(true);
    env.frame(16, flying);
    env.rotateStart();
    env.rotateBy(10);
    expect(env.handTurns()).toBe(1);
    expect(env.chasing()).toBe(false);
    expect(env.following()).toBe(true);
  });

  it('ignores a hand turn below the threshold (a wobbly tilt)', () => {
    const env = setup(true, 'globe');
    env.setChasing(true);
    env.frame(16, flying);
    env.rotateStart();
    env.rotateBy(1);
    env.rotateBy(1);
    expect(env.chasing()).toBe(true);
    env.rotateBy(2);
    expect(env.chasing()).toBe(false);
  });

  it('is not ended by its own turning (no originalEvent)', () => {
    const env = setup(true, 'globe');
    env.setChasing(true);
    for (let i = 0; i < 30; i += 1) env.frame(16, flying);
    env.emit('rotate', {});
    expect(env.chasing()).toBe(true);
  });
});

describe('refreshment close-up on the globe (specs/016 FR-021, FR-022)', () => {
  const drop = refreshmentTimes(route, 2026).find((t) => t.kind === 'air-drop')!;
  const during = getJourneyState(route, 2026, drop.startUtc + 1000);
  const after = getJourneyState(route, 2026, drop.endUtc + 1000);

  it('zooms one level in during a refreshment and back afterwards', () => {
    const env = setup(true, 'globe', 5);
    env.frame(16); // following starts: tilt
    for (let i = 0; i < 40; i++) env.frame(100, during, drop.startUtc + 1000);
    expect(env.zoom()).toBeCloseTo(6);
    for (let i = 0; i < 40; i++) env.frame(100, after, drop.endUtc + 1000);
    expect(env.zoom()).toBeCloseTo(5);
  });

  it('stops and keeps the visitor zoom after a wheel zoom', () => {
    const env = setup(true, 'globe', 5);
    env.frame(16);
    env.frame(100, during, drop.startUtc + 1000);
    env.frame(100, during, drop.startUtc + 1100);
    env.wheel();
    const z = env.zoom();
    expect(z).toBeGreaterThan(5);
    for (let i = 0; i < 40; i++) env.frame(100, during, drop.startUtc + 2000);
    for (let i = 0; i < 40; i++) env.frame(100, after, drop.endUtc + 1000);
    expect(env.zoom()).toBe(z);
  });

  it('leaves the 2D zoom alone', () => {
    const env = setup(true, 'mercator', 5);
    for (let i = 0; i < 10; i++) env.frame(100, during, drop.startUtc + 1000);
    expect(env.zoom()).toBe(5);
    expect(env.controller.closeUp()).toBeNull();
  });

  it('gives the 2D map the zoom from before the close-up', () => {
    const env = setup(true, 'globe', 5);
    env.frame(16);
    for (let i = 0; i < 30; i++) env.frame(100, during, drop.startUtc + 1000);
    expect(env.zoom()).toBeCloseTo(6);
    env.setProjection('mercator');
    env.frame(16, during, drop.startUtc + 1000);
    expect(env.zoom()).toBe(5);
  });

  // specs/025 FR-004 to FR-006.
  const santaAt: [number, number] = [during.position.lon, during.position.lat];
  const sceneCenter = (env: ReturnType<typeof setup>) => {
    const view = env.controller.closeUp();
    const zoom = env.zoom();
    return closeUpCenter({
      position: santaAt,
      headingDeg: during.headingDeg,
      lengthPx: closeUpSizePx(zoom, { width: 1440, height: 900 }, view),
      zoom,
      view,
      ...env.camera(),
    });
  };

  it('centres on the scene in the air, also behind the gift-bringer', () => {
    for (const chasing of [false, true]) {
      const env = setup(true, 'globe', 5);
      env.setChasing(chasing);
      env.frame(16);
      for (let i = 0; i < 60; i++) env.frame(100, during, drop.startUtc + 1000);
      expect(env.controller.closeUp()).toMatchObject({
        scene: { kind: 'air-drop', bringer: 'santa' },
        amount: 1,
      });
      const center = env.jumps.at(-1)!;
      expect(center[0]).toBeCloseTo(sceneCenter(env)[0], 6);
      expect(center[1]).toBeCloseTo(sceneCenter(env)[1], 6);
      expect(Math.hypot(center[0] - santaAt[0], center[1] - santaAt[1])).toBeGreaterThan(0.5);
    }
  });

  it('keeps the gift-bringer large after visitor input and until following stops', () => {
    const env = setup(true, 'globe', 5);
    env.frame(16);
    for (let i = 0; i < 30; i++) env.frame(100, during, drop.startUtc + 1000);
    env.wheel();
    for (let i = 0; i < 30; i++) env.frame(100, during, drop.startUtc + 1000);
    expect(env.controller.closeUp()?.amount).toBe(1);
    env.setFollowing(false);
    for (let i = 0; i < 30; i++) env.frame(100, during, drop.startUtc + 1000);
    expect(env.controller.closeUp()).toBeNull();
  });
});
