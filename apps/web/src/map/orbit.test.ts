import { describe, expect, it, vi } from 'vitest';
import { CHASE_BREAK_DEG } from './camera.ts';
import { createOrbitHandler, orbitDelta, orbitKey, type OrbitMap } from './orbit.ts';

describe('orbitDelta', () => {
  it('turns with horizontal and tilts with vertical movement, like MapLibre’s right-drag', () => {
    expect(orbitDelta(10, 0)).toEqual({ bearing: 5, pitch: -0 });
    expect(orbitDelta(0, -10)).toEqual({ bearing: 0, pitch: 5 });
    expect(orbitDelta(-4, 6)).toEqual({ bearing: -2, pitch: -3 });
  });
});

describe('orbitKey', () => {
  it('maps the arrow keys to 15° turns and 10° tilts (FR-005)', () => {
    expect(orbitKey('ArrowLeft')).toEqual({ bearing: -15, pitch: 0 });
    expect(orbitKey('ArrowRight')).toEqual({ bearing: 15, pitch: 0 });
    expect(orbitKey('ArrowUp')).toEqual({ bearing: 0, pitch: 10 });
    expect(orbitKey('ArrowDown')).toEqual({ bearing: 0, pitch: -10 });
    expect(orbitKey('Enter')).toBeNull();
  });
});

function pointer(
  type: string,
  init: {
    id?: number;
    x?: number;
    y?: number;
    pointerType?: string;
    button?: number;
    ctrlKey?: boolean;
    shiftKey?: boolean;
    timeStamp?: number;
  } = {},
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  // A read-only getter on Event: defined, not assigned.
  if (init.timeStamp !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: init.timeStamp });
  }
  return Object.assign(event, {
    pointerId: init.id ?? 1,
    clientX: init.x ?? 0,
    clientY: init.y ?? 0,
    pointerType: init.pointerType ?? 'mouse',
    button: init.button ?? 0,
    ctrlKey: init.ctrlKey ?? false,
    shiftKey: init.shiftKey ?? false,
    isPrimary: (init.id ?? 1) === 1,
  });
}

function key(code: string, mods: Partial<Record<'shiftKey' | 'ctrlKey', boolean>> = {}) {
  return new KeyboardEvent('keydown', { key: code, bubbles: true, cancelable: true, ...mods });
}

function setup(
  options: { active?: boolean; chasing?: boolean; bearing?: number; pitch?: number } = {},
) {
  let active = options.active ?? true;
  let chasing = options.chasing ?? false;
  let bearing = options.bearing ?? 0;
  let pitch = options.pitch ?? 50;
  const jumps: { bearing?: number; pitch?: number }[] = [];
  const eases: { zoom: number; duration: number }[] = [];
  const zoom = 5;
  const map: OrbitMap = {
    getBearing: () => bearing,
    getPitch: () => pitch,
    getMaxPitch: () => 60,
    getZoom: () => zoom,
    easeTo: (o, data) => {
      // Marked as the visitor's, or a close-up would undo the zoom (specs/025 FR-006).
      expect(data?.originalEvent).toBeInstanceOf(Event);
      eases.push(o);
    },
    jumpTo: (o) => {
      jumps.push(o);
      if (o.bearing !== undefined) bearing = o.bearing;
      if (o.pitch !== undefined) pitch = o.pitch;
    },
  };
  const target = document.createElement('div');
  document.body.append(target);
  const captured: number[] = [];
  target.setPointerCapture = (id: number) => {
    captured.push(id);
  };
  target.releasePointerCapture = vi.fn();
  target.hasPointerCapture = (id: number) => captured.includes(id);
  const onHandTurn = vi.fn(() => {
    chasing = false;
  });
  const handler = createOrbitHandler({
    target,
    map,
    isActive: () => active,
    isChasing: () => chasing,
    onHandTurn,
  });
  const fire = (event: Event) => target.dispatchEvent(event);
  return {
    handler,
    map,
    target,
    fire,
    jumps,
    eases,
    captured,
    onHandTurn,
    camera: () => ({ bearing, pitch }),
    setActive: (next: boolean) => {
      active = next;
    },
  };
}

describe('createOrbitHandler', () => {
  it('orbits with a left-mouse drag while active (FR-003)', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 100, y: 100 }));
    env.fire(pointer('pointermove', { x: 120, y: 80 }));
    expect(env.camera()).toEqual({ bearing: 10, pitch: 60 });
    expect(env.captured).toEqual([1]);
  });

  it('orbits with a one-finger touch drag', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 0, y: 0, pointerType: 'touch' }));
    env.fire(pointer('pointermove', { x: -20, y: 0, pointerType: 'touch' }));
    expect(env.camera().bearing).toBe(-10);
  });

  it('still orbits when the pointer cannot be captured', () => {
    const env = setup();
    env.target.setPointerCapture = () => {
      throw new DOMException('not active', 'NotFoundError');
    };
    env.fire(pointer('pointerdown', { x: 0, y: 0 }));
    env.fire(pointer('pointermove', { x: 20, y: 0 }));
    env.fire(pointer('pointerup', { x: 20, y: 0 }));
    expect(env.camera().bearing).toBe(10);
  });

  it('ignores the first 3 px so a tap still clicks a stop', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 100, y: 100 }));
    env.fire(pointer('pointermove', { x: 102, y: 101 }));
    env.fire(pointer('pointerup', { x: 102, y: 101 }));
    expect(env.jumps).toEqual([]);
    expect(env.captured).toEqual([]);
  });

  it('clamps the tilt between flat and the map’s maximum (FR-002)', () => {
    const env = setup({ pitch: 55 });
    env.fire(pointer('pointerdown', { x: 0, y: 100 }));
    env.fire(pointer('pointermove', { x: 0, y: 0 }));
    expect(env.camera().pitch).toBe(60);
    env.fire(pointer('pointermove', { x: 0, y: 400 }));
    expect(env.camera().pitch).toBe(0);
  });

  it('does nothing while inactive (not following, or 2D)', () => {
    const env = setup({ active: false });
    env.fire(pointer('pointerdown', { x: 0, y: 0 }));
    env.fire(pointer('pointermove', { x: 50, y: 50 }));
    expect(env.fire(key('ArrowLeft'))).toBe(true);
    expect(env.jumps).toEqual([]);
  });

  it('leaves right-drag and Ctrl-drag to MapLibre', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 0, y: 0, button: 2 }));
    env.fire(pointer('pointermove', { x: 50, y: 0, button: 2 }));
    env.fire(pointer('pointerup', { button: 2 }));
    env.fire(pointer('pointerdown', { x: 0, y: 0, ctrlKey: true }));
    env.fire(pointer('pointermove', { x: 50, y: 0, ctrlKey: true }));
    expect(env.jumps).toEqual([]);
  });

  it('leaves Shift-drag to MapLibre’s box zoom', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 0, y: 0, shiftKey: true }));
    env.fire(pointer('pointermove', { x: 50, y: 0, shiftKey: true }));
    expect(env.jumps).toEqual([]);
  });

  it('leaves a quick tap-then-drag to MapLibre’s one-finger zoom', () => {
    const env = setup();
    const touch = { pointerType: 'touch' };
    env.fire(pointer('pointerdown', { ...touch, id: 3, x: 0, y: 0, timeStamp: 1000 }));
    env.fire(pointer('pointerup', { ...touch, id: 3, x: 0, y: 0, timeStamp: 1080 }));
    env.fire(pointer('pointerdown', { ...touch, id: 4, x: 0, y: 0, timeStamp: 1250 }));
    env.fire(pointer('pointermove', { ...touch, id: 4, x: 0, y: 60, timeStamp: 1300 }));
    env.fire(pointer('pointerup', { ...touch, id: 4, x: 0, y: 60, timeStamp: 1350 }));
    expect(env.jumps).toEqual([]);
    // A tap far away, or a press after the window, orbits.
    env.fire(pointer('pointerdown', { ...touch, id: 6, x: 0, y: 0, timeStamp: 2000 }));
    env.fire(pointer('pointerup', { ...touch, id: 6, x: 0, y: 0, timeStamp: 2050 }));
    env.fire(pointer('pointerdown', { ...touch, id: 7, x: 200, y: 0, timeStamp: 2150 }));
    env.fire(pointer('pointermove', { ...touch, id: 7, x: 220, y: 0, timeStamp: 2200 }));
    env.fire(pointer('pointerup', { ...touch, id: 7, x: 220, y: 0, timeStamp: 2250 }));
    expect(env.camera().bearing).toBe(10);
    // A later drag orbits again.
    env.fire(pointer('pointerdown', { ...touch, id: 5, x: 0, y: 0, timeStamp: 3000 }));
    env.fire(pointer('pointermove', { ...touch, id: 5, x: 20, y: 0, timeStamp: 3050 }));
    expect(env.camera().bearing).toBe(20);
  });

  it('treats a second press 400 ms after a tap as MapLibre’s zoom too (its 500 ms window)', () => {
    const env = setup();
    const touch = { pointerType: 'touch' };
    env.fire(pointer('pointerdown', { ...touch, id: 3, x: 0, y: 0, timeStamp: 1000 }));
    env.fire(pointer('pointerup', { ...touch, id: 3, x: 0, y: 0, timeStamp: 1080 }));
    env.fire(pointer('pointerdown', { ...touch, id: 4, x: 10, y: 10, timeStamp: 1480 }));
    env.fire(pointer('pointermove', { ...touch, id: 4, x: 10, y: 70, timeStamp: 1500 }));
    expect(env.jumps).toEqual([]);
  });

  it('zooms in at the centre on a double-click while active, out with Shift', () => {
    const env = setup();
    const dbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
    env.fire(dbl);
    expect(dbl.defaultPrevented).toBe(true);
    env.fire(new MouseEvent('dblclick', { bubbles: true, shiftKey: true }));
    expect(env.eases).toEqual([
      { zoom: 6, duration: 300 },
      { zoom: 4, duration: 300 },
    ]);
  });

  it('zooms in at the centre on a touch double-tap, once, while active', () => {
    const env = setup();
    const touch = { pointerType: 'touch' };
    env.fire(pointer('pointerdown', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1000 }));
    env.fire(pointer('pointerup', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1060 }));
    env.fire(pointer('pointerdown', { ...touch, id: 4, x: 55, y: 52, timeStamp: 1200 }));
    env.fire(pointer('pointerup', { ...touch, id: 4, x: 55, y: 52, timeStamp: 1260 }));
    const derived = new MouseEvent('dblclick', { bubbles: true });
    Object.defineProperty(derived, 'timeStamp', { value: 1270 });
    env.fire(derived);
    expect(env.eases).toEqual([{ zoom: 6, duration: 300 }]);
    expect(env.jumps).toEqual([]);
  });

  it('does not zoom when the second press of a double-tap drags (MapLibre’s zoom)', () => {
    const env = setup();
    const touch = { pointerType: 'touch' };
    env.fire(pointer('pointerdown', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1000 }));
    env.fire(pointer('pointerup', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1060 }));
    env.fire(pointer('pointerdown', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1200 }));
    env.fire(pointer('pointermove', { ...touch, id: 4, x: 50, y: 150, timeStamp: 1300 }));
    env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 150, timeStamp: 1400 }));
    expect(env.eases).toEqual([]);
  });

  describe('a second press that is not a tap does not zoom', () => {
    const touch = { pointerType: 'touch' };
    function firstTap(env: ReturnType<typeof setup>) {
      env.fire(pointer('pointerdown', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1000 }));
      env.fire(pointer('pointerup', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1060 }));
      env.fire(pointer('pointerdown', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1200 }));
    }

    it('a zoom drag that comes back to where it started', () => {
      const env = setup();
      firstTap(env);
      env.fire(pointer('pointermove', { ...touch, id: 4, x: 50, y: 150, timeStamp: 1300 }));
      env.fire(pointer('pointermove', { ...touch, id: 4, x: 50, y: 55, timeStamp: 1400 }));
      env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 55, timeStamp: 1450 }));
      expect(env.eases).toEqual([]);
    });

    it('a second finger landing (pinch)', () => {
      const env = setup();
      firstTap(env);
      env.fire(pointer('pointerdown', { ...touch, id: 5, x: 150, y: 50, timeStamp: 1250 }));
      env.fire(pointer('pointerup', { ...touch, id: 5, x: 180, y: 50, timeStamp: 1350 }));
      env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1360 }));
      expect(env.eases).toEqual([]);
    });

    it('a cancelled press', () => {
      const env = setup();
      firstTap(env);
      env.fire(pointer('pointercancel', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1250 }));
      expect(env.eases).toEqual([]);
    });

    it('a tap right after a cancelled second press', () => {
      const env = setup();
      firstTap(env);
      env.fire(pointer('pointerdown', { ...touch, id: 5, x: 150, y: 50, timeStamp: 1250 }));
      env.fire(pointer('pointerup', { ...touch, id: 5, x: 150, y: 50, timeStamp: 1280 }));
      env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1290 }));
      env.fire(pointer('pointerdown', { ...touch, id: 6, x: 50, y: 50, timeStamp: 1300 }));
      env.fire(pointer('pointerup', { ...touch, id: 6, x: 50, y: 50, timeStamp: 1340 }));
      expect(env.eases).toEqual([]);
    });

    it('a cancelled first press', () => {
      const env = setup();
      env.fire(pointer('pointerdown', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1000 }));
      env.fire(pointer('pointercancel', { ...touch, id: 3, x: 50, y: 50, timeStamp: 1060 }));
      env.fire(pointer('pointerdown', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1200 }));
      env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 50, timeStamp: 1260 }));
      expect(env.eases).toEqual([]);
    });

    it('a long hold', () => {
      const env = setup();
      firstTap(env);
      env.fire(pointer('pointerup', { ...touch, id: 4, x: 50, y: 50, timeStamp: 3200 }));
      expect(env.eases).toEqual([]);
    });
  });

  it('leaves double-click to MapLibre while inactive', () => {
    const env = setup({ active: false });
    env.fire(new MouseEvent('dblclick', { bubbles: true }));
    expect(env.eases).toEqual([]);
  });

  it('hands over to MapLibre’s two-finger gestures when a second finger lands', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { id: 1, x: 0, y: 0, pointerType: 'touch' }));
    env.fire(pointer('pointermove', { id: 1, x: 20, y: 0, pointerType: 'touch' }));
    const before = env.jumps.length;
    env.fire(pointer('pointerdown', { id: 2, x: 100, y: 0, pointerType: 'touch' }));
    env.fire(pointer('pointermove', { id: 1, x: 80, y: 0, pointerType: 'touch' }));
    expect(env.jumps).toHaveLength(before);
  });

  it('forgets a finger lifted outside the map', () => {
    const env = setup();
    const touch = { pointerType: 'touch' };
    env.fire(pointer('pointerdown', { ...touch, id: 7, x: 0, y: 0, timeStamp: 1000 }));
    document.dispatchEvent(pointer('pointerup', { ...touch, id: 7, timeStamp: 1100 }));
    env.fire(pointer('pointerdown', { ...touch, id: 8, x: 0, y: 0, timeStamp: 2000 }));
    env.fire(pointer('pointermove', { ...touch, id: 8, x: 20, y: 0, timeStamp: 2050 }));
    expect(env.camera().bearing).toBe(10);
  });

  it('stops orbiting once the pointer is released', () => {
    const env = setup();
    env.fire(pointer('pointerdown', { x: 0, y: 0 }));
    env.fire(pointer('pointermove', { x: 20, y: 0 }));
    env.fire(pointer('pointerup', { x: 20, y: 0 }));
    env.fire(pointer('pointermove', { x: 80, y: 0 }));
    expect(env.camera().bearing).toBe(10);
  });

  it('orbits with plain arrow keys and stops MapLibre from panning (FR-005)', () => {
    const env = setup();
    const event = key('ArrowRight');
    const bubbled = vi.fn();
    env.target.addEventListener('keydown', bubbled);
    env.fire(event);
    expect(event.defaultPrevented).toBe(true);
    expect(bubbled).not.toHaveBeenCalled();
    expect(env.camera()).toEqual({ bearing: 15, pitch: 50 });
    env.fire(key('ArrowDown'));
    expect(env.camera().pitch).toBe(40);
  });

  it('leaves Shift + arrows and other keys to MapLibre', () => {
    const env = setup();
    expect(env.fire(key('ArrowRight', { shiftKey: true }))).toBe(true);
    expect(env.fire(key('+'))).toBe(true);
    expect(env.jumps).toEqual([]);
  });

  describe('while "Behind Santa" is on (FR-011)', () => {
    it('ignores a small sideways wobble but still tilts', () => {
      const env = setup({ chasing: true });
      env.fire(pointer('pointerdown', { x: 0, y: 100 }));
      env.fire(pointer('pointermove', { x: 4, y: 80 })); // 2° sideways, 10° tilt
      expect(env.camera()).toEqual({ bearing: 0, pitch: 60 });
      expect(env.onHandTurn).not.toHaveBeenCalled();
    });

    it('ends the chase view once the turn adds up to the threshold, and applies it', () => {
      const env = setup({ chasing: true });
      env.fire(pointer('pointerdown', { x: 0, y: 0 }));
      env.fire(pointer('pointermove', { x: 4, y: 0 }));
      env.fire(pointer('pointermove', { x: 2 * CHASE_BREAK_DEG + 4, y: 0 }));
      expect(env.onHandTurn).toHaveBeenCalledTimes(1);
      expect(env.camera().bearing).toBeCloseTo(CHASE_BREAK_DEG + 2);
    });

    it('ends it at once for an arrow-key turn, but not for an arrow-key tilt', () => {
      const env = setup({ chasing: true });
      env.fire(key('ArrowUp'));
      expect(env.onHandTurn).not.toHaveBeenCalled();
      env.fire(key('ArrowLeft'));
      expect(env.onHandTurn).toHaveBeenCalledTimes(1);
      expect(env.camera().bearing).toBe(-15);
    });
  });

  it('sets touch-action none while active so touch drags reach it', () => {
    const env = setup();
    env.handler.sync();
    expect(env.target.style.touchAction).toBe('none');
    env.setActive(false);
    env.handler.sync();
    expect(env.target.style.touchAction).toBe('');
  });

  it('marks its moves as the visitor’s, so a compass reset in progress stops', () => {
    const env = setup();
    const data: unknown[] = [];
    const jumpTo = env.map.jumpTo.bind(env.map);
    env.map.jumpTo = (o, eventData) => {
      data.push(eventData);
      return jumpTo(o);
    };
    const event = key('ArrowLeft');
    env.fire(event);
    expect(data).toEqual([{ originalEvent: event }]);
  });

  it('removes its listeners on dispose', () => {
    const env = setup();
    env.handler.dispose();
    env.fire(pointer('pointerdown', { x: 0, y: 0 }));
    env.fire(pointer('pointermove', { x: 50, y: 0 }));
    env.fire(key('ArrowLeft'));
    expect(env.jumps).toEqual([]);
  });
});
