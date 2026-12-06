import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBellPlayer, LOOKAHEAD_S, TICK_MS, type BellDeps } from './bellPlayer.ts';
import { TROT_INTERVAL_S } from './rhythm.ts';

class FakeParam {
  value = 0;
  targets: number[] = [];
  setTargetAtTime(value: number) {
    this.targets.push(value);
    this.value = value;
  }
  cancelScheduledValues() {}
}

class FakeSource {
  buffer: unknown = null;
  playbackRate = { value: 1 };
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stopped = false;
  disconnected = false;
  connect = vi.fn();
  start(when = 0) {
    this.startedAt = when;
  }
  stop() {
    this.stopped = true;
  }
  disconnect() {
    this.disconnected = true;
  }
}

const BUFFER = { duration: 0.8 };

function fakes() {
  const sources: FakeSource[] = [];
  const gains: {
    gain: FakeParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  let decode: (data: ArrayBuffer) => Promise<unknown> = () => Promise.resolve(BUFFER);
  const context = {
    currentTime: 0,
    state: 'suspended',
    destination: {},
    close: vi.fn(() => Promise.resolve()),
    resume: vi.fn(() => {
      context.state = 'running';
      return Promise.resolve();
    }),
    createGain: vi.fn(() => {
      const gain = { gain: new FakeParam(), connect: vi.fn(), disconnect: vi.fn() };
      gains.push(gain);
      return gain;
    }),
    createBuffer: vi.fn(() => ({ duration: 0 })),
    createBufferSource: vi.fn(() => {
      const source = new FakeSource();
      sources.push(source);
      return source;
    }),
    decodeAudioData: vi.fn((data: ArrayBuffer) => decode(data)),
  };
  const timers = new Map<number, { due: number; fn: () => void }>();
  let nextId = 1;
  const createContext = vi.fn(() => context);
  const fetchAudio = vi.fn(() => Promise.resolve(new ArrayBuffer(8)));
  const deps: BellDeps = {
    createContext,
    fetchAudio,
    seed: 1,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { due: context.currentTime + ms / 1000 - 1e-9, fn });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
  };
  /** Advance the audio clock by `seconds`, firing the scheduler's tick timers on the way. */
  const advance = (seconds: number) => {
    const steps = Math.round((seconds * 1000) / TICK_MS);
    for (let i = 0; i < steps; i++) {
      context.currentTime += TICK_MS / 1000;
      for (const [id, timer] of [...timers]) {
        if (timer.due > context.currentTime) continue;
        timers.delete(id);
        timer.fn();
      }
    }
  };
  const failDecode = () => {
    decode = () => Promise.reject(new Error('EncodingError'));
  };
  /** Sources that are real shakes (not the silent buffer played on unlock). */
  const shakes = () => sources.filter((s) => s.buffer === BUFFER);
  return { context, deps, createContext, fetchAudio, sources, shakes, gains, advance, failDecode };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function ready(f: ReturnType<typeof fakes>) {
  const player = createBellPlayer('bell.wav', f.deps);
  player.unlock();
  await flush();
  return player;
}

describe('createBellPlayer', () => {
  let f: ReturnType<typeof fakes>;
  beforeEach(() => {
    f = fakes();
  });

  it('does nothing before unlock: no context, no fetch (FR-005)', () => {
    const player = createBellPlayer('bell.wav', f.deps);
    player.setMode('trot');
    f.advance(1);
    expect(f.createContext).not.toHaveBeenCalled();
    expect(f.fetchAudio).not.toHaveBeenCalled();
    expect(player.state.unlocked).toBe(false);
    expect(player.state.playing).toBe(false);
  });

  it('on unlock: creates the graph once, resumes, plays a silent buffer, loads the sample', async () => {
    const player = createBellPlayer('bell.wav', f.deps);
    player.unlock();
    player.unlock();
    expect(f.createContext).toHaveBeenCalledTimes(1);
    expect(f.context.resume).toHaveBeenCalled();
    expect(f.sources[0]?.startedAt).toBe(0);
    expect(f.fetchAudio).toHaveBeenCalledTimes(1);
    expect(f.fetchAudio).toHaveBeenCalledWith('bell.wav');
    await flush();
    expect(player.state.loaded).toBe(true);
    expect(player.state.ready).toBe(true);
  });

  it('reports unsupported when there is no Web Audio', () => {
    f.deps.createContext = () => null;
    const player = createBellPlayer('bell.wav', f.deps);
    player.unlock();
    expect(player.state.supported).toBe(false);
  });

  it('trots: schedules shakes ahead on a steady beat through the master gain (FR-003)', async () => {
    const player = await ready(f);
    player.setGain(0.5);
    player.setMode('trot');
    expect(player.state.playing).toBe(true);
    expect(player.state.mode).toBe('trot');
    f.advance(10);
    const times = f.shakes().map((s) => s.startedAt ?? Number.NaN);
    // 10 s at about 2.3 a second
    expect(times.length).toBeGreaterThanOrEqual(20);
    expect(times.length).toBeLessThanOrEqual(26);
    for (let i = 1; i < times.length; i++) {
      const gap = (times[i] ?? 0) - (times[i - 1] ?? 0);
      expect(Math.abs(gap - TROT_INTERVAL_S)).toBeLessThanOrEqual(TROT_INTERVAL_S * 0.1);
    }
    // Every shake is scheduled at most the look-ahead into the future.
    for (const t of times) expect(t).toBeLessThanOrEqual(f.context.currentTime + LOOKAHEAD_S);
    expect(player.state.shakes).toBe(times.length);
    const master = f.gains[0];
    expect(master?.gain.targets.at(-1)).toBe(0.5);
  });

  it('waits for the sample before ringing, then starts', async () => {
    const player = createBellPlayer('bell.wav', f.deps);
    player.unlock();
    player.setMode('trot');
    f.advance(0.1);
    expect(f.shakes()).toHaveLength(0);
    await flush();
    f.advance(1);
    expect(f.shakes().length).toBeGreaterThan(0);
  });

  it('switches trot -> idle -> trot within 0.3 s and never schedules in the past (SC-004)', async () => {
    const player = await ready(f);
    player.setMode('trot');
    f.advance(3);
    const switchAt = f.context.currentTime;
    const before = f.shakes().length;
    player.setMode('idle');
    f.advance(0.3);
    const idleFirst = f.shakes()[before];
    // A shake already queued may still sound; the idle jingle starts at once.
    expect(idleFirst?.startedAt).toBeGreaterThanOrEqual(switchAt);
    expect(idleFirst?.startedAt).toBeLessThanOrEqual(switchAt + 0.3);
    f.advance(20);
    const idle = f.shakes().slice(before);
    expect(idle.length).toBeLessThanOrEqual(1 + 20 / 1.5);

    const backAt = f.context.currentTime;
    const count = f.shakes().length;
    player.setMode('trot');
    f.advance(0.3);
    expect(f.shakes()[count]?.startedAt).toBeLessThanOrEqual(backAt + 0.3);
    for (const s of f.shakes()) expect(s.startedAt).toBeGreaterThanOrEqual(0);
  });

  it('turning off fades out, stops scheduling and stops sources after the fade (FR-007)', async () => {
    const player = await ready(f);
    player.setGain(0.6);
    player.setMode('trot');
    f.advance(2);
    player.setMode('silent');
    expect(player.state.playing).toBe(false);
    expect(f.gains[0]?.gain.targets.at(-1)).toBe(0);
    const count = f.shakes().length;
    f.advance(1);
    expect(f.shakes()).toHaveLength(count);
    expect(f.shakes().every((s) => s.stopped)).toBe(true);
  });

  it('turning back on during the fade keeps going without a gap', async () => {
    const player = await ready(f);
    player.setGain(0.6);
    player.setMode('trot');
    f.advance(1);
    player.setMode('silent');
    f.advance(0.1);
    player.setMode('trot');
    expect(f.gains[0]?.gain.targets.at(-1)).toBe(0.6);
    f.advance(1);
    expect(f.shakes().filter((s) => s.stopped)).toHaveLength(0);
  });

  it('pauseNow stops every source at once and resumes without a burst (FR-008)', async () => {
    const player = await ready(f);
    player.setMode('trot');
    f.advance(1);
    player.pauseNow();
    expect(f.shakes().every((s) => s.stopped)).toBe(true);
    expect(player.state.playing).toBe(false);
    // Time passes while hidden: nothing is scheduled.
    const count = f.shakes().length;
    f.advance(30);
    expect(f.shakes()).toHaveLength(count);
    player.setMode('trot');
    f.advance(0.05);
    const resumed = f.shakes().slice(count);
    expect(resumed.length).toBeLessThanOrEqual(2);
  });

  it('forgets ended sources so long sessions do not grow', async () => {
    const player = await ready(f);
    player.setMode('trot');
    f.advance(5);
    for (const s of f.shakes()) s.onended?.();
    expect(f.shakes().every((s) => s.disconnected)).toBe(true);
    player.pauseNow();
    // Ended sources are not stopped again (they were released).
    expect(f.shakes().filter((s) => s.stopped)).toHaveLength(0);
  });

  it('goes quiet without throwing if the sample fails to load or decode (FR-009)', async () => {
    f.failDecode();
    const player = await ready(f);
    player.setMode('trot');
    f.advance(2);
    expect(player.state.failed).toBe(true);
    expect(player.state.playing).toBe(false);
    expect(f.shakes()).toHaveLength(0);
    expect(f.fetchAudio).toHaveBeenCalledTimes(1);
  });

  it('dispose stops sources, timers and closes the context', async () => {
    const player = await ready(f);
    player.setMode('trot');
    f.advance(1);
    player.dispose();
    expect(f.context.close).toHaveBeenCalled();
    expect(f.shakes().every((s) => s.stopped)).toBe(true);
    const count = f.shakes().length;
    f.advance(2);
    player.setMode('trot');
    expect(f.shakes()).toHaveLength(count);
  });

  it('clamps the distance gain to 0..1', async () => {
    const player = await ready(f);
    player.setMode('trot');
    player.setGain(3);
    expect(f.gains[0]?.gain.targets.at(-1)).toBe(1);
    player.setGain(Number.NaN);
    expect(f.gains[0]?.gain.targets.at(-1)).toBe(0);
  });
});
