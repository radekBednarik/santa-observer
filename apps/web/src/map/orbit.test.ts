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
  } = {},
) {
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    pointerId: init.id ?? 1,
    clientX: init.x ?? 0,
    clientY: init.y ?? 0,
    pointerType: init.pointerType ?? 'mouse',
    button: init.button ?? 0,
    ctrlKey: init.ctrlKey ?? false,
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
  const map: OrbitMap = {
    getBearing: () => bearing,
    getPitch: () => pitch,
    getMaxPitch: () => 60,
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
    target,
    fire,
    jumps,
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
    env.fire(pointer('pointerdown', { id: 7, x: 0, y: 0, pointerType: 'touch' }));
    document.dispatchEvent(pointer('pointerup', { id: 7, pointerType: 'touch' }));
    env.fire(pointer('pointerdown', { id: 8, x: 0, y: 0, pointerType: 'touch' }));
    env.fire(pointer('pointermove', { id: 8, x: 20, y: 0, pointerType: 'touch' }));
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

  it('removes its listeners on dispose', () => {
    const env = setup();
    env.handler.dispose();
    env.fire(pointer('pointerdown', { x: 0, y: 0 }));
    env.fire(pointer('pointermove', { x: 50, y: 0 }));
    env.fire(key('ArrowLeft'));
    expect(env.jumps).toEqual([]);
  });
});
