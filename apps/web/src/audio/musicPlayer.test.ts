import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMusicPlayer,
  CROSSFADE_S,
  MUSIC_GAIN,
  PAUSE_AFTER_MS,
  PRELOAD_S,
  type MusicDeps,
  type MusicElement,
} from './musicPlayer.ts';

const TRACKS = [
  { file: 'a.mp3', url: '/a.mp3' },
  { file: 'b.mp3', url: '/b.mp3' },
  { file: 'c.mp3', url: '/c.mp3' },
] as const;
const LENGTH_S = 120;

class FakeElement implements MusicElement {
  src = '';
  currentTime = 0;
  duration = LENGTH_S;
  playing = false;
  plays = 0;
  /** What play() does: allowed, or refused as without a user gesture. */
  static refuse = false;
  private listeners: Record<string, (() => void)[]> = {};
  play() {
    this.plays++;
    if (FakeElement.refuse) {
      return Promise.reject(Object.assign(new Error('no gesture'), { name: 'NotAllowedError' }));
    }
    this.playing = true;
    // Without a file the promise stays pending, as in browsers.
    return this.src === '' ? new Promise<void>(() => undefined) : Promise.resolve();
  }
  pause() {
    this.playing = false;
  }
  load() {
    this.currentTime = 0;
  }
  removeAttribute() {
    this.src = '';
  }
  addEventListener(type: string, listener: () => void) {
    (this.listeners[type] ??= []).push(listener);
  }
  fire(type: 'timeupdate' | 'ended' | 'error') {
    for (const listener of this.listeners[type] ?? []) listener();
  }
  /** Play on to `seconds` before the end. */
  toEnd(seconds: number) {
    this.currentTime = this.duration - seconds;
    this.fire('timeupdate');
  }
}

const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

function setup() {
  const elements: FakeElement[] = [];
  const gains: { target: number; disconnect: () => void }[] = [];
  const timers = new Map<number, () => void>();
  const requests: { url: string; resolve: () => void; reject: () => void }[] = [];
  const unloaded: string[] = [];
  let timer = 0;
  const ctx = {
    currentTime: 0,
    state: 'running',
    resume: vi.fn(() => Promise.resolve()),
    createGain: () => {
      const entry = { target: 0, disconnect: vi.fn() };
      gains.push(entry);
      return {
        gain: {
          setTargetAtTime: (value: number) => (entry.target = value),
          cancelScheduledValues: () => undefined,
        },
        connect: vi.fn(),
        disconnect: entry.disconnect,
      };
    },
    createMediaElementSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
  };
  let available = true;
  let auto = true;
  let broken = (_url: string) => false;
  const deps: MusicDeps = {
    context: () => (available ? { ctx, destination: {} } : null),
    createElement: () => {
      const element = new FakeElement();
      elements.push(element);
      return element;
    },
    load: (url) =>
      new Promise((resolve, reject) => {
        const request = {
          url,
          resolve: () => {
            resolve(`blob:${url}#${String(requests.length)}`);
          },
          reject: () => {
            reject(new Error('offline'));
          },
        };
        requests.push(request);
        if (auto) (broken(url) ? request.reject : request.resolve)();
      }),
    unload: (url) => unloaded.push(url),
    setTimeout: (callback, ms) => {
      expect(ms).toBe(PAUSE_AFTER_MS);
      timers.set(++timer, callback);
      return timer;
    },
    clearTimeout: (id) => timers.delete(id),
  };
  const player = createMusicPlayer(TRACKS, deps, () => 0);
  return {
    player,
    elements,
    gains,
    requests,
    unloaded,
    ctx,
    deck: (i: number) => elements[i] ?? new FakeElement(),
    level: (i: number) => gains[i]?.target,
    elapse: () => {
      for (const [id, callback] of [...timers]) {
        timers.delete(id);
        callback();
      }
    },
    set: (options: { available?: boolean; auto?: boolean; broken?: (url: string) => boolean }) => {
      available = options.available ?? available;
      auto = options.auto ?? auto;
      broken = options.broken ?? broken;
    },
  };
}

type Setup = ReturnType<typeof setup>;
async function playing(s: Setup) {
  s.player.setWanted(true);
  s.player.unlock();
  await flush();
  expect(s.player.state.status).toBe('playing');
}

describe('createMusicPlayer (specs/027)', () => {
  let s: Setup;
  beforeEach(() => {
    FakeElement.refuse = false;
    s = setup();
  });

  it('requests nothing before a gesture, nor while music is not wanted (FR-002, FR-007)', async () => {
    s.player.setWanted(true);
    await flush();
    expect(s.requests).toHaveLength(0);
    expect(s.player.state.needsGesture).toBe(true);

    s.player.setWanted(false);
    s.player.unlock();
    await flush();
    expect(s.requests).toHaveLength(0);
    expect(s.elements).toHaveLength(0);
  });

  it('fades a track in after the first gesture', async () => {
    await playing(s);
    expect(s.requests.map((r) => r.url)).toEqual(['/a.mp3']);
    expect(s.deck(0).playing).toBe(true);
    expect(s.level(0)).toBe(MUSIC_GAIN);
    expect(s.player.state).toMatchObject({ track: 'a.mp3', started: 1, needsGesture: false });
  });

  it('readies both elements inside the gesture without letting the spare one play', async () => {
    s.player.setWanted(true);
    s.player.unlock();
    expect(s.elements.map((e) => e.plays > 0)).toEqual([true, true]);
    await flush();
    expect(s.deck(1).playing).toBe(false);
  });

  it('waits for the audio context', async () => {
    s.set({ available: false });
    s.player.setWanted(true);
    s.player.unlock();
    expect(s.elements).toHaveLength(0);
    s.set({ available: true });
    s.player.unlock();
    await flush();
    expect(s.player.state.status).toBe('playing');
  });

  it('tries again on the next gesture when playing was refused', async () => {
    FakeElement.refuse = true;
    s.player.setWanted(true);
    s.player.unlock();
    await flush();
    expect(s.player.state.needsGesture).toBe(true);
    FakeElement.refuse = false;
    s.player.unlock();
    await flush();
    expect(s.player.state.needsGesture).toBe(false);
    expect(s.deck(0).playing).toBe(true);
    expect(s.requests).toHaveLength(1);
    expect(s.player.state.started).toBe(1);
  });

  it('loads the next track near the end and crossfades into it (FR-005, FR-007)', async () => {
    await playing(s);
    s.deck(0).toEnd(PRELOAD_S + 1);
    expect(s.requests).toHaveLength(1);
    s.deck(0).toEnd(PRELOAD_S);
    s.deck(0).toEnd(PRELOAD_S - 1);
    await flush();
    expect(s.requests).toHaveLength(2);
    expect(s.deck(1).playing).toBe(false);

    s.deck(0).toEnd(CROSSFADE_S);
    expect(s.deck(0).playing).toBe(true);
    expect(s.deck(1).playing).toBe(true);
    expect([s.level(0), s.level(1)]).toEqual([0, MUSIC_GAIN]);
    expect(s.player.state).toMatchObject({ track: 'b.mp3', started: 2 });

    s.deck(0).fire('ended');
    expect(s.unloaded).toHaveLength(1);
    expect(s.deck(0).src).toBe('');
    // And on to the third on the first deck.
    s.deck(1).toEnd(PRELOAD_S);
    await flush();
    s.deck(1).toEnd(CROSSFADE_S - 1);
    expect(s.player.state).toMatchObject({ track: 'c.mp3', started: 3 });
    expect([s.level(0), s.level(1)]).toEqual([MUSIC_GAIN, 0]);
  });

  it('plays a late next track as soon as it is here', async () => {
    await playing(s);
    s.set({ auto: false });
    s.deck(0).toEnd(PRELOAD_S);
    s.deck(0).toEnd(1);
    s.deck(0).fire('ended');
    expect(s.player.state.status).toBe('loading');
    expect(s.requests).toHaveLength(2);
    s.requests[1]?.resolve();
    await flush();
    expect(s.player.state).toMatchObject({ status: 'playing', track: 'b.mp3' });
    expect(s.deck(1).playing).toBe(true);
  });

  it('fades out, pauses and continues at the same place (FR-010)', async () => {
    await playing(s);
    s.deck(0).currentTime = 42;
    s.player.setWanted(false);
    expect(s.level(0)).toBe(0);
    expect(s.player.state.status).toBe('paused');
    s.elapse();
    expect(s.deck(0).playing).toBe(false);
    s.player.setWanted(true);
    expect(s.deck(0).playing).toBe(true);
    expect(s.deck(0).currentTime).toBe(42);
    expect(s.level(0)).toBe(MUSIC_GAIN);
    expect(s.requests).toHaveLength(1);
    expect(s.player.state.started).toBe(1);
  });

  it('switched back on during the fade-out, it is not paused afterwards', async () => {
    await playing(s);
    s.player.setWanted(false);
    s.player.setWanted(true);
    s.elapse();
    expect(s.deck(0).playing).toBe(true);
    expect(s.level(0)).toBe(MUSIC_GAIN);
  });

  it('switched off while loading, starts nothing until wanted again', async () => {
    s.set({ auto: false });
    s.player.setWanted(true);
    s.player.unlock();
    s.player.setWanted(false);
    s.requests[0]?.resolve();
    await flush();
    expect(s.deck(0).playing).toBe(false);
    expect(s.player.state.status).toBe('paused');
    s.player.setWanted(true);
    await flush();
    expect(s.deck(0).playing).toBe(true);
    expect(s.requests).toHaveLength(1);
  });

  it.each([true, false])(
    'switched off during a crossfade, only the new track comes back (pause elapsed: %s)',
    async (elapsed) => {
      await playing(s);
      s.deck(0).toEnd(PRELOAD_S);
      await flush();
      s.deck(0).toEnd(CROSSFADE_S);
      s.player.setWanted(false);
      if (elapsed) s.elapse();
      s.player.setWanted(true);
      expect(s.deck(0).playing).toBe(false);
      expect(s.deck(0).src).toBe('');
      expect(s.deck(1).playing).toBe(true);
      expect(s.player.state.track).toBe('b.mp3');
    },
  );

  it('keeps a preloaded track over a pause', async () => {
    await playing(s);
    s.deck(0).toEnd(PRELOAD_S);
    await flush();
    s.player.setWanted(false);
    s.elapse();
    s.player.setWanted(true);
    s.deck(0).toEnd(CROSSFADE_S);
    expect(s.player.state.track).toBe('b.mp3');
    expect(s.requests).toHaveLength(2);
  });

  it('skips a track that cannot be downloaded or decoded (FR-011)', async () => {
    s.set({ broken: (url) => url === '/a.mp3' });
    await playing(s);
    expect(s.player.state.track).toBe('b.mp3');
    s.deck(0).fire('error');
    await flush();
    expect(s.player.state).toMatchObject({ status: 'playing', track: 'c.mp3' });
    expect(s.unloaded).toHaveLength(1);
  });

  it('gives up after a whole failed round and tries again when wanted again (FR-011)', async () => {
    s.set({ broken: () => true });
    s.player.setWanted(true);
    s.player.unlock();
    await flush();
    expect(s.requests).toHaveLength(TRACKS.length);
    expect(s.player.state.status).toBe('failed');
    s.set({ broken: () => false });
    s.player.setWanted(false);
    s.player.setWanted(true);
    await flush();
    expect(s.player.state.status).toBe('playing');
  });

  it('resumes an interrupted audio context when wanted again', async () => {
    await playing(s);
    s.player.setWanted(false);
    s.ctx.state = 'interrupted';
    s.player.setWanted(true);
    expect(s.ctx.resume).toHaveBeenCalled();
  });

  it('stops and frees everything on dispose, also a download on its way', async () => {
    await playing(s);
    s.set({ auto: false });
    s.deck(0).toEnd(PRELOAD_S);
    s.player.dispose();
    s.requests[1]?.resolve();
    await flush();
    expect(s.elements.some((e) => e.playing)).toBe(false);
    expect(s.unloaded).toHaveLength(2);
    s.player.setWanted(true);
    s.player.unlock();
    expect(s.player.state.started).toBe(1);
  });
});
