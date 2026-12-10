// Soft jingle bells through Web Audio (specs/008, change of 2026-12-06): one decoded clip, looped
// seamlessly by a look-ahead scheduler on the audio clock ("A Tale of Two Clocks"): a new copy
// starts every LOOP_PERIOD_S while the previous one rings out. Copies play into a master gain set
// to distance volume x mode level, so arriving at a stop only softens the loop, it never restarts
// it. Nothing is created before unlock() (called from the first user interaction, for autoplay
// policies). Failures never throw: if the clip cannot be loaded or decoded, the player goes quiet
// until reload.
import { modeLevel, nextLoopStart, type BellMode } from './rhythm.ts';
import { createLittleBell, type LittleBell } from './littleBell.ts';
import { mulberry32 } from '../map/model/gifts.ts';

/** Which bells ring: Santa's sleigh bells or Ježíšek's little bell (specs/012 FR-016). */
export type BellVoice = 'sleigh' | 'little-bell';

/** Seed of the little bell's pauses: the same night rings the same way in tests. */
const LITTLE_BELL_SEED = 1224;

/** Gain time constant in seconds: changes settle in about half a second (specs/007 FR-012). */
const GAIN_TIME_CONSTANT_S = 0.15;
/** How long the fade-out runs before the remaining copies are stopped. */
const FADE_OUT_MS = 400;
/** How often the scheduler wakes up. */
export const TICK_MS = 50;
/** How far ahead of the audio clock copies are scheduled. */
export const LOOKAHEAD_S = 0.2;

interface GainParam {
  value: number;
  setTargetAtTime(value: number, startTime: number, timeConstant: number): unknown;
  cancelScheduledValues(startTime: number): unknown;
}

interface AudioNodeLike {
  connect(destination: unknown): unknown;
  disconnect(): void;
}

interface GainNodeLike extends AudioNodeLike {
  gain: GainParam;
}

interface BufferSourceLike extends AudioNodeLike {
  buffer: unknown;
  playbackRate: { value: number };
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BellAudioContext {
  readonly currentTime: number;
  /** 'running' once audio can be heard (after resume() inside a user gesture). */
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): unknown;
  createBufferSource(): BufferSourceLike;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
}

export interface BellDeps {
  /** null when the browser has no Web Audio. */
  createContext(): BellAudioContext | null;
  /** The clip's bytes; rejects on a network or HTTP error. */
  fetchAudio(url: string): Promise<ArrayBuffer>;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface BellPlayerState {
  supported: boolean;
  unlocked: boolean;
  /** The audio context is running: gestures are no longer needed. */
  readonly ready: boolean;
  /** The clip is decoded. */
  loaded: boolean;
  /** Looping (flying or parked) and not failed; the fade-out counts as stopped. */
  readonly playing: boolean;
  mode: BellMode;
  /** Copies of the clip started so far. */
  loops: number;
  voice: BellVoice;
  /** Little-bell strikes started so far (specs/012). */
  strikes: number;
  /** The clip failed to load or decode: silent until reload. */
  failed: boolean;
}

export interface BellPlayer {
  /**
   * Call from every user gesture until `state.ready`: creates the audio graph and starts loading
   * the clip once, and (on each call) resumes the context with a silent buffer, which iOS only
   * allows in a gesture.
   */
  unlock(): void;
  /** Loop at full level, loop softly, or fade out to silence. */
  setMode(mode: BellMode): void;
  /** Stop at once, without the fade (page hidden). */
  pauseNow(): void;
  /** Target distance gain, applied smoothly while playing. */
  setGain(gain: number): void;
  /** Ring the sleigh-bell loop or the little bell's strikes (specs/012); silent until loaded. */
  setVoice(voice: BellVoice): void;
  /** He has just arrived at a stop: the little bell rings its arrival strikes. */
  arrive(): void;
  /** Stop everything and close the audio context; the player is dead afterwards. */
  dispose(): void;
  /**
   * The player's audio context and its output, for the refreshment sounds (specs/016 R9): they
   * share the unlock and so play wherever the bells may. null before unlock and after dispose.
   */
  context(): { ctx: BellAudioContext; destination: unknown } | null;
  readonly state: Readonly<BellPlayerState>;
}

type ContextConstructor = new () => BellAudioContext;

/** Whether this browser can play the bells at all. */
export function isAudioSupported(): boolean {
  const scope = globalThis as { AudioContext?: unknown; webkitAudioContext?: unknown };
  return typeof scope.AudioContext === 'function' || typeof scope.webkitAudioContext === 'function';
}

export const browserBellDeps = (): BellDeps => ({
  createContext() {
    const scope = globalThis as {
      AudioContext?: ContextConstructor;
      webkitAudioContext?: ContextConstructor;
    };
    const Context = scope.AudioContext ?? scope.webkitAudioContext;
    if (!Context) return null;
    try {
      return new Context();
    } catch {
      return null;
    }
  },
  async fetchAudio(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
    return response.arrayBuffer();
  },
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => {
    window.clearTimeout(id);
  },
});

export interface BellPlayerOptions {
  /** Ježíšek's little bell clip; without it the little-bell voice stays silent. */
  littleBellUrl?: string;
  /** Seeded source of the little bell's pauses (tests inject one). */
  rng?: () => number;
}

export function createBellPlayer(
  url: string,
  deps: BellDeps = browserBellDeps(),
  options: BellPlayerOptions = {},
): BellPlayer {
  let context: BellAudioContext | null = null;
  let master: GainNodeLike | null = null;
  let buffer: unknown = null;
  let littleBuffer: unknown = null;
  const rng = options.rng ?? mulberry32(LITTLE_BELL_SEED);
  let littleBell: LittleBell = createLittleBell(rng);
  let arrived = false;
  let disposed = false;
  let targetGain = 0;
  let tickTimer: number | null = null;
  let fadeTimer: number | null = null;
  /** Start of the latest copy on the audio clock, or null when the loop is not running. */
  let lastStart: number | null = null;
  const voices = new Set<BufferSourceLike>();

  const state: BellPlayerState = {
    supported: true,
    unlocked: false,
    get ready() {
      return context?.state === 'running';
    },
    loaded: false,
    get playing() {
      return state.mode !== 'silent' && !state.failed;
    },
    mode: 'silent',
    loops: 0,
    voice: 'sleigh',
    strikes: 0,
    failed: false,
  };

  const rampTo = (value: number) => {
    if (!context || !master) return;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(value, context.currentTime, GAIN_TIME_CONSTANT_S);
  };
  /** Distance volume times the mode's level; the little bell sets each strike's own level. */
  const applyLevel = () => {
    rampTo(state.voice === 'little-bell' ? targetGain : targetGain * modeLevel(state.mode));
  };

  const release = (source: BufferSourceLike) => {
    voices.delete(source);
    source.onended = null;
    source.disconnect();
  };

  const stopAll = () => {
    for (const source of [...voices]) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      release(source);
    }
  };

  const cancelTimer = (id: number | null) => {
    if (id !== null) deps.clearTimeout(id);
  };

  const startCopy = (time: number) => {
    if (!context || !master) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    source.onended = () => {
      release(source);
    };
    voices.add(source);
    source.start(Math.max(time, context.currentTime));
    state.loops++;
  };

  /** One strike of the little bell at `time`, at `level` of the distance volume. */
  const startStrike = (time: number, level: number) => {
    if (!context || !master) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = level;
    source.buffer = littleBuffer;
    source.connect(gain);
    gain.connect(master);
    source.onended = () => {
      release(source);
      gain.disconnect();
    };
    voices.add(source);
    source.start(Math.max(time, context.currentTime));
    state.strikes++;
  };

  const schedule = () => {
    if (!context) return;
    if (state.voice === 'little-bell') {
      if (littleBuffer === null) return;
      const strikes = littleBell.update(context.currentTime, state.mode, arrived);
      arrived = false;
      for (const strike of strikes) startStrike(strike.at, strike.level);
      return;
    }
    if (buffer === null) return;
    const now = context.currentTime;
    for (;;) {
      const start = nextLoopStart(lastStart, now);
      if (start > now + LOOKAHEAD_S) return;
      startCopy(start);
      lastStart = start;
    }
  };

  const tick = () => {
    tickTimer = null;
    if (disposed || !state.playing) return;
    schedule();
    tickTimer = deps.setTimeout(tick, TICK_MS);
  };

  const stopTicking = () => {
    cancelTimer(tickTimer);
    tickTimer = null;
  };

  const fail = () => {
    state.failed = true;
    state.mode = 'silent';
    stopTicking();
    rampTo(0);
    stopAll();
  };

  const primeSilently = () => {
    if (!context) return;
    void context.resume().catch(() => undefined);
    try {
      const source = context.createBufferSource();
      source.buffer = context.createBuffer(1, 1, 22050);
      source.connect(context.destination);
      source.start(0);
    } catch {
      // Not needed outside iOS.
    }
  };

  const loadLittleBell = (littleUrl: string) => {
    deps
      .fetchAudio(littleUrl)
      .then((data) => {
        if (disposed || !context) throw new Error('disposed');
        return context.decodeAudioData(data);
      })
      .then((decoded) => {
        if (!disposed) littleBuffer = decoded;
      })
      .catch(() => {
        // Only Ježíšek's bell is missing: the sleigh bells keep ringing for Santa.
      });
  };

  const load = () => {
    if (options.littleBellUrl) loadLittleBell(options.littleBellUrl);
    deps
      .fetchAudio(url)
      .then((data) => {
        if (disposed || !context) throw new Error('disposed');
        return context.decodeAudioData(data);
      })
      .then((decoded) => {
        if (disposed) return;
        buffer = decoded;
        state.loaded = true;
      })
      .catch(() => {
        if (!disposed) fail();
      });
  };

  return {
    state,
    unlock() {
      if (disposed || !state.supported) return;
      if (state.unlocked) {
        if (!state.ready) primeSilently();
        return;
      }
      try {
        context = deps.createContext();
        if (!context) {
          state.supported = false;
          return;
        }
        master = context.createGain();
        master.gain.setTargetAtTime(0, context.currentTime, GAIN_TIME_CONSTANT_S);
        master.connect(context.destination);
        state.unlocked = true;
        primeSilently();
        load();
      } catch {
        state.supported = false;
        context = null;
        master = null;
      }
    },
    setMode(mode) {
      if (disposed || !state.unlocked || state.failed || mode === state.mode) return;
      state.mode = mode;
      if (mode === 'silent') {
        arrived = false;
        stopTicking();
        rampTo(0);
        cancelTimer(fadeTimer);
        fadeTimer = deps.setTimeout(() => {
          fadeTimer = null;
          if (state.playing) return;
          stopAll();
          lastStart = null;
        }, FADE_OUT_MS);
        return;
      }
      // Flying <-> parked only changes the level: the loop keeps its pulse (FR-004).
      cancelTimer(fadeTimer);
      fadeTimer = null;
      applyLevel();
      tickTimer ??= deps.setTimeout(tick, 0);
    },
    pauseNow() {
      if (disposed) return;
      arrived = false;
      littleBell = createLittleBell(rng);
      state.mode = 'silent';
      stopTicking();
      cancelTimer(fadeTimer);
      fadeTimer = null;
      rampTo(0);
      stopAll();
      lastStart = null;
    },
    setGain(gain) {
      const clamped = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 0;
      if (clamped === targetGain) return;
      targetGain = clamped;
      if (state.playing) applyLevel();
    },
    setVoice(voice) {
      if (disposed || voice === state.voice) return;
      // A switch of gift-bringer: the other bells start afresh at the current level.
      state.voice = voice;
      stopAll();
      lastStart = null;
      arrived = false;
      littleBell = createLittleBell(rng);
      if (state.playing) applyLevel();
    },
    arrive() {
      if (disposed || !state.playing) return;
      arrived = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTicking();
      cancelTimer(fadeTimer);
      fadeTimer = null;
      stopAll();
      state.mode = 'silent';
      if (context) void context.close().catch(() => undefined);
    },
    context() {
      if (disposed || !context) return null;
      return { ctx: context, destination: context.destination };
    },
  };
}
