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

let blockResume = false;

function fakes() {
  blockResume = false;
  const element = new FakeElement();
  const gain = { gain: new FakeParam(), connect: vi.fn() };
  const context = {
    currentTime: 0,
    state: 'suspended' as AudioContextState,
    close: vi.fn(() => Promise.resolve()),
    destination: {},
    resume: vi.fn(() => {
      if (!blockResume) context.state = 'running';
      return Promise.resolve();
    }),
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
    expect(f.element.plays).toBe(2); // primed in the gesture, then played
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
    expect(f.element.plays).toBe(5); // priming + 4 tracks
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

  it('primes the element inside the unlocking gesture, silently (iOS)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    expect(f.element.plays).toBe(1);
    expect(f.element.paused).toBe(true);
    expect(f.gain.gain.value).toBe(0);
    expect(player.state.ready).toBe(true);
  });

  it('stays not ready while the context cannot run, and retries on the next gesture', () => {
    blockResume = true;
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    expect(player.state.unlocked).toBe(true);
    expect(player.state.ready).toBe(false);
    blockResume = false;
    player.unlock();
    expect(player.state.ready).toBe(true);
    expect(f.createContext).toHaveBeenCalledTimes(1);
  });

  it('tries again when a play request was refused', async () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    f.element.rejectPlay = true;
    player.setPlaying(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(player.state.playing).toBe(false);
    f.element.rejectPlay = false;
    f.runTimers(); // the retry interval passes
    player.setPlaying(true);
    expect(f.element.paused).toBe(false);
    expect(player.state.playing).toBe(true);
  });

  it('pauses at once when told to (hidden page)', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    player.pauseNow();
    expect(f.element.paused).toBe(true);
    expect(player.state.playing).toBe(false);
  });

  it('releases the audio context and element on dispose', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    player.dispose();
    expect(f.element.paused).toBe(true);
    expect(f.element.src).toBe('');
    expect(f.context.close).toHaveBeenCalled();
    player.setPlaying(true);
    expect(f.element.paused).toBe(true);
  });

  it('ignores element events after dispose', () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    player.setPlaying(true);
    player.dispose();
    f.element.emit('error');
    f.element.emit('ended');
    expect(f.element.src).toBe('');
  });

  it('does not retry a refused play every frame: waits for a gesture or a second', async () => {
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    f.element.rejectPlay = true;
    player.setPlaying(true);
    await Promise.resolve();
    await Promise.resolve();
    const plays = f.element.plays;
    for (let i = 0; i < 10; i++) player.setPlaying(true);
    expect(f.element.plays).toBe(plays);
    f.runTimers(); // a second later
    player.setPlaying(true);
    expect(f.element.plays).toBe(plays + 1);
  });

  it('keeps a newer play when an older one is aborted', async () => {
    let rejectFirst: (error: Error) => void = () => {};
    const player = createCarolPlayer(URLS, f.deps);
    player.unlock();
    f.element.play = () => {
      f.element.plays++;
      f.element.paused = false;
      return f.element.plays === 2
        ? new Promise<void>((_, reject) => {
            rejectFirst = reject;
          })
        : Promise.resolve();
    };
    player.setPlaying(true); // play A (pending)
    player.pauseNow();
    player.setPlaying(true); // play B
    rejectFirst(new Error('AbortError'));
    await Promise.resolve();
    await Promise.resolve();
    expect(player.state.playing).toBe(true);
  });
});
