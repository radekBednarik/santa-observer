import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBellPlayer, LOOKAHEAD_S, TICK_MS, type BellDeps } from './bellPlayer.ts';
import { LOOP_PERIOD_S, modeLevel } from './rhythm.ts';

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

const BUFFER = { duration: 4.1 };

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
  const fetchAudio = vi.fn((_url: string) => Promise.resolve(new ArrayBuffer(8)));
  const deps: BellDeps = {
    createContext,
    fetchAudio,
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
  /** Copies of the clip (not the silent buffer played on unlock). */
  const copies = () => sources.filter((s) => s.buffer === BUFFER);
  return { context, deps, createContext, fetchAudio, sources, copies, gains, advance, failDecode };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function ready(f: ReturnType<typeof fakes>) {
  const player = createBellPlayer('bells.mp3', f.deps);
  player.unlock();
  await flush();
  return player;
}

const starts = (f: ReturnType<typeof fakes>) => f.copies().map((s) => s.startedAt ?? Number.NaN);
const masterTarget = (f: ReturnType<typeof fakes>) => f.gains[0]?.gain.targets.at(-1);

describe('createBellPlayer', () => {
  let f: ReturnType<typeof fakes>;
  beforeEach(() => {
    f = fakes();
  });

  it('does nothing before unlock: no context, no fetch (FR-005)', () => {
    const player = createBellPlayer('bells.mp3', f.deps);
    player.setMode('flying');
    f.advance(1);
    expect(f.createContext).not.toHaveBeenCalled();
    expect(f.fetchAudio).not.toHaveBeenCalled();
    expect(player.state.unlocked).toBe(false);
    expect(player.state.playing).toBe(false);
  });

  it('on unlock: creates the graph once, resumes, plays a silent buffer, loads the clip', async () => {
    const player = createBellPlayer('bells.mp3', f.deps);
    player.unlock();
    player.unlock();
    expect(f.createContext).toHaveBeenCalledTimes(1);
    expect(f.context.resume).toHaveBeenCalled();
    expect(f.sources[0]?.startedAt).toBe(0);
    expect(f.fetchAudio).toHaveBeenCalledTimes(1);
    expect(f.fetchAudio).toHaveBeenCalledWith('bells.mp3');
    await flush();
    expect(player.state.loaded).toBe(true);
    expect(player.state.ready).toBe(true);
  });

  it('shares its audio context for the refreshment sounds once unlocked (specs/016 R9)', async () => {
    const player = createBellPlayer('bells.mp3', f.deps);
    expect(player.context()).toBeNull();
    player.unlock();
    await flush();
    expect(player.context()).toEqual({ ctx: f.context, destination: f.context.destination });
    player.dispose();
    expect(player.context()).toBeNull();
  });

  it('reports unsupported when there is no Web Audio', () => {
    f.deps.createContext = () => null;
    const player = createBellPlayer('bells.mp3', f.deps);
    player.unlock();
    expect(player.state.supported).toBe(false);
  });

  it('loops the clip seamlessly in flight: a new copy every loop period (FR-003)', async () => {
    const player = await ready(f);
    player.setGain(0.5);
    player.setMode('flying');
    expect(player.state.playing).toBe(true);
    f.advance(12);
    const times = starts(f);
    expect(times.length).toBeGreaterThanOrEqual(5);
    expect(times.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < times.length; i++) {
      expect((times[i] ?? 0) - (times[i - 1] ?? 0)).toBeCloseTo(LOOP_PERIOD_S, 6);
    }
    for (const t of times) expect(t).toBeLessThanOrEqual(f.context.currentTime + LOOKAHEAD_S);
    expect(player.state.loops).toBe(times.length);
    expect(masterTarget(f)).toBe(0.5);
  });

  it('waits for the clip before playing, then starts', async () => {
    const player = createBellPlayer('bells.mp3', f.deps);
    player.unlock();
    player.setMode('flying');
    f.advance(0.1);
    expect(f.copies()).toHaveLength(0);
    await flush();
    f.advance(0.1);
    expect(f.copies()).toHaveLength(1);
  });

  it('softens at a stop without restarting the loop, and comes back up on departure (FR-004)', async () => {
    const player = await ready(f);
    player.setGain(0.5);
    player.setMode('flying');
    f.advance(3);
    const before = starts(f);
    player.setMode('parked');
    expect(masterTarget(f)).toBeCloseTo(0.5 * modeLevel('parked'));
    f.advance(6);
    player.setMode('flying');
    expect(masterTarget(f)).toBe(0.5);
    f.advance(3);
    const times = starts(f);
    expect(times.slice(0, before.length)).toEqual(before);
    for (let i = 1; i < times.length; i++) {
      expect((times[i] ?? 0) - (times[i - 1] ?? 0)).toBeCloseTo(LOOP_PERIOD_S, 6);
    }
  });

  it('distance changes at a stop keep the softer level', async () => {
    const player = await ready(f);
    player.setMode('parked');
    player.setGain(0.8);
    expect(masterTarget(f)).toBeCloseTo(0.8 * modeLevel('parked'));
  });

  it('turning off fades out, stops scheduling and stops copies after the fade (FR-007)', async () => {
    const player = await ready(f);
    player.setGain(0.6);
    player.setMode('flying');
    f.advance(3);
    player.setMode('silent');
    expect(player.state.playing).toBe(false);
    expect(masterTarget(f)).toBe(0);
    const count = f.copies().length;
    f.advance(3);
    expect(f.copies()).toHaveLength(count);
    expect(f.copies().every((s) => s.stopped)).toBe(true);
  });

  it('turning back on during the fade keeps the loop going on its pulse', async () => {
    const player = await ready(f);
    player.setGain(0.6);
    player.setMode('flying');
    f.advance(1);
    player.setMode('silent');
    f.advance(0.1);
    player.setMode('flying');
    expect(masterTarget(f)).toBe(0.6);
    f.advance(4);
    expect(f.copies().filter((s) => s.stopped)).toHaveLength(0);
    const times = starts(f);
    expect((times[1] ?? 0) - (times[0] ?? 0)).toBeCloseTo(LOOP_PERIOD_S, 6);
  });

  it('pauseNow stops every copy at once and resumes without a burst (FR-008)', async () => {
    const player = await ready(f);
    player.setMode('flying');
    f.advance(3);
    player.pauseNow();
    expect(f.copies().every((s) => s.stopped)).toBe(true);
    expect(player.state.playing).toBe(false);
    const count = f.copies().length;
    f.advance(30);
    expect(f.copies()).toHaveLength(count);
    player.setMode('flying');
    f.advance(0.05);
    expect(f.copies().slice(count)).toHaveLength(1);
  });

  it('forgets ended copies so long sessions do not grow', async () => {
    const player = await ready(f);
    player.setMode('flying');
    f.advance(10);
    for (const s of f.copies()) s.onended?.();
    expect(f.copies().every((s) => s.disconnected)).toBe(true);
    player.pauseNow();
    expect(f.copies().filter((s) => s.stopped)).toHaveLength(0);
  });

  it('goes quiet without throwing if the clip fails to load or decode (FR-009)', async () => {
    f.failDecode();
    const player = await ready(f);
    player.setMode('flying');
    f.advance(2);
    expect(player.state.failed).toBe(true);
    expect(player.state.playing).toBe(false);
    expect(f.copies()).toHaveLength(0);
    expect(f.fetchAudio).toHaveBeenCalledTimes(1);
  });

  it('dispose stops copies, timers and closes the context', async () => {
    const player = await ready(f);
    player.setMode('flying');
    f.advance(1);
    player.dispose();
    expect(f.context.close).toHaveBeenCalled();
    expect(f.copies().every((s) => s.stopped)).toBe(true);
    const count = f.copies().length;
    f.advance(3);
    player.setMode('flying');
    expect(f.copies()).toHaveLength(count);
  });

  it('clamps the distance gain to 0..1', async () => {
    const player = await ready(f);
    player.setMode('flying');
    player.setGain(3);
    expect(masterTarget(f)).toBe(1);
    player.setGain(Number.NaN);
    expect(masterTarget(f)).toBe(0);
  });
});

describe("Ježíšek's little bell voice (specs/012 FR-016)", () => {
  const LITTLE = { duration: 1.6 };
  let f: ReturnType<typeof fakes>;
  beforeEach(() => {
    f = fakes();
    f.fetchAudio.mockImplementation((url: string) =>
      Promise.resolve(new ArrayBuffer(url === 'little.wav' ? 16 : 8)),
    );
    f.context.decodeAudioData = vi.fn((data: ArrayBuffer) =>
      Promise.resolve(data.byteLength === 16 ? LITTLE : BUFFER),
    );
  });

  async function readyWithLittleBell() {
    const player = createBellPlayer('bells.mp3', f.deps, {
      littleBellUrl: 'little.wav',
      rng: () => 0,
    });
    player.unlock();
    await flush();
    await flush();
    return player;
  }
  const strikes = () => f.sources.filter((s) => s.buffer === LITTLE);

  it('loads both clips on unlock and starts with the sleigh bells', async () => {
    const player = await readyWithLittleBell();
    expect(f.fetchAudio).toHaveBeenCalledWith('little.wav');
    expect(f.fetchAudio).toHaveBeenCalledWith('bells.mp3');
    expect(player.state.voice).toBe('sleigh');
    player.setMode('flying');
    f.advance(1);
    expect(f.copies().length).toBeGreaterThan(0);
    expect(strikes()).toHaveLength(0);
  });

  it('rings single soft strikes in flight instead of the loop', async () => {
    const player = await readyWithLittleBell();
    player.setVoice('little-bell');
    player.setGain(0.6);
    player.setMode('flying');
    f.advance(10);
    expect(f.copies()).toHaveLength(0);
    // rng 0: a ring at once, then every 4 s.
    expect(strikes().map((s) => Math.round((s.startedAt ?? 0) * 10) / 10)).toEqual([0.1, 4.1, 8.1]);
    expect(player.state.strikes).toBe(3);
    // The master follows distance only; each strike carries its own level.
    expect(masterTarget(f)).toBe(0.6);
    expect(f.gains.slice(1).map((g) => g.gain.value)).toEqual([0.5, 0.5, 0.5]);
  });

  it('rings three strikes on arrival, then stays quiet at the stop', async () => {
    const player = await readyWithLittleBell();
    player.setVoice('little-bell');
    player.setMode('parked');
    player.arrive();
    f.advance(0.1);
    expect(strikes().map((s) => s.startedAt)).toHaveLength(3);
    f.advance(20);
    expect(strikes()).toHaveLength(3);
  });

  it('ignores an arrival while silent', async () => {
    const player = await readyWithLittleBell();
    player.setVoice('little-bell');
    player.arrive();
    player.setMode('parked');
    f.advance(1);
    expect(strikes()).toHaveLength(0);
  });

  it('goes back to the sleigh-bell loop when Santa is chosen again', async () => {
    const player = await readyWithLittleBell();
    player.setVoice('little-bell');
    player.setMode('flying');
    f.advance(1);
    player.setVoice('sleigh');
    f.advance(1);
    expect(player.state.voice).toBe('sleigh');
    expect(f.copies().length).toBeGreaterThan(0);
    expect(strikes().every((s) => s.stopped)).toBe(true);
  });

  it('keeps the sleigh bells when only the little bell fails to load', async () => {
    f.context.decodeAudioData = vi.fn((data: ArrayBuffer) =>
      data.byteLength === 16 ? Promise.reject(new Error('bad')) : Promise.resolve(BUFFER),
    );
    const player = await readyWithLittleBell();
    expect(player.state.failed).toBe(false);
    player.setMode('flying');
    f.advance(1);
    expect(f.copies().length).toBeGreaterThan(0);
    player.setVoice('little-bell');
    f.advance(5);
    expect(strikes()).toHaveLength(0);
  });
});
