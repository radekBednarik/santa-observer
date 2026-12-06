import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCarolPlayer, type AudioDeps } from './carolPlayer.ts';

class FakeParam {
  value = 0;
  targets: number[] = [];
  setTargetAtTime(value: number) {
    this.targets.push(value);
    this.value = value;
  }
  cancelScheduledValues() {}
}

class FakeElement {
  src = '';
  preload = '';
  paused = true;
  plays = 0;
  listeners = new Map<string, () => void>();
  rejectPlay = false;
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener);
  }
  play() {
    this.plays++;
    if (this.rejectPlay) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  emit(type: string) {
    this.listeners.get(type)?.();
  }
}

function fakes() {
  const element = new FakeElement();
  const gain = { gain: new FakeParam(), connect: vi.fn() };
  const context = {
    currentTime: 0,
    state: 'suspended',
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createMediaElementSource: vi.fn(() => ({ connect: vi.fn() })),
    createGain: vi.fn(() => gain),
  };
  const timers: (() => void)[] = [];
  const createContext = vi.fn(() => context);
  const deps: AudioDeps = {
    createContext,
    createElement: () => element,
    setTimeout: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimeout: (id) => {
      timers[id - 1] = () => {};
    },
  };
  const runTimers = () => {
    for (const fn of timers.splice(0)) fn();
  };
  return { element, gain, context, deps, createContext, runTimers };
}

const URLS = ['a.mp3', 'b.mp3', 'c.mp3'];

describe('createCarolPlayer', () => {
  let f: ReturnType<typeof fakes>;
  beforeEach(() => {
    f = fakes();
  });

  it('does nothing before unlock: no context, no element playing (FR-008)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.setPlaying(true);
    expect(f.createContext).not.toHaveBeenCalled();
    expect(f.element.plays).toBe(0);
    expect(player.state.unlocked).toBe(false);
  });

  it('creates the audio graph lazily on unlock, once', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.unlock();
    expect(f.createContext).toHaveBeenCalledTimes(1);
    expect(f.element.preload).toBe('none');
    expect(f.context.resume).toHaveBeenCalled();
    expect(player.state.unlocked).toBe(true);
  });

  it('plays the first track and fades the gain in when asked to play', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setGain(0.4);
    player.setPlaying(true);
    expect(f.element.src).toBe('a.mp3');
    expect(f.element.plays).toBe(1);
    expect(f.gain.gain.targets.at(-1)).toBe(0.4);
    expect(player.state.playing).toBe(true);
    expect(player.state.track).toBe('a.mp3');
  });

  it('smooths gain changes while playing (FR-012)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    player.setGain(0.1);
    player.setGain(0.5);
    expect(f.gain.gain.targets.slice(-2)).toEqual([0.1, 0.5]);
  });

  it('fades out and then pauses when stopped (FR-009)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setGain(0.5);
    player.setPlaying(true);
    player.setPlaying(false);
    expect(f.gain.gain.targets.at(-1)).toBe(0);
    expect(f.element.paused).toBe(false);
    f.runTimers();
    expect(f.element.paused).toBe(true);
    expect(player.state.playing).toBe(false);
  });

  it('keeps playing if restarted before the fade-out ends', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    player.setPlaying(false);
    player.setPlaying(true);
    f.runTimers();
    expect(f.element.paused).toBe(false);
  });

  it('moves on to the next track at the end and loops the playlist', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    f.element.emit('ended');
    expect(f.element.src).toBe('b.mp3');
    f.element.emit('ended');
    f.element.emit('ended');
    expect(f.element.src).toBe('a.mp3');
    expect(f.element.plays).toBe(4);
  });

  it('skips a track that fails to load (FR-015)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    f.element.emit('error');
    expect(f.element.src).toBe('b.mp3');
    expect(player.state.failed).toBe(false);
  });

  it('goes quiet for good when every track fails', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    f.element.emit('error');
    f.element.emit('error');
    f.element.emit('error');
    expect(player.state.failed).toBe(true);
    expect(player.state.playing).toBe(false);
    const plays = f.element.plays;
    player.setPlaying(true);
    expect(f.element.plays).toBe(plays);
  });

  it('forgives earlier failures once a track plays', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    f.element.emit('error');
    f.element.emit('error');
    f.element.emit('playing');
    f.element.emit('error');
    expect(player.state.failed).toBe(false);
  });

  it('survives a rejected play() and unsupported audio without throwing', async () => {
    f.element.rejectPlay = true;
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    expect(() => {
      player.setPlaying(true);
    }).not.toThrow();
    await Promise.resolve();

    const none = createCarolPlayer(URLS, { ...f.deps, createContext: () => null });
    none.unlock();
    none.setPlaying(true);
    none.setGain(1);
    expect(none.state.supported).toBe(false);
    expect(none.state.playing).toBe(false);
  });
});
