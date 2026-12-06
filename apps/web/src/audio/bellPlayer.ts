// Sleigh bells through Web Audio (specs/008 R2): one decoded shake, replayed on a beat by a
// look-ahead scheduler on the audio clock ("A Tale of Two Clocks"). Each shake is a buffer source
// with its own gain (accent) into a master gain (distance volume). Nothing is created before
// unlock() (called from the first user interaction, for autoplay policies). Failures never throw:
// if the sample cannot be loaded or decoded, the player goes quiet until reload.
import { createRng } from './random.ts';
import { planShake, type BellMode, type Shake } from './rhythm.ts';

/** Gain time constant in seconds: changes settle in about half a second (specs/007 FR-012). */
const GAIN_TIME_CONSTANT_S = 0.15;
/** How long the fade-out runs before the remaining shakes are stopped. */
const FADE_OUT_MS = 400;
/** How often the scheduler wakes up. */
export const TICK_MS = 50;
/** How far ahead of the audio clock shakes are scheduled. */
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
  /** The sample's bytes; rejects on a network or HTTP error. */
  fetchAudio(url: string): Promise<ArrayBuffer>;
  /** Seed of the shakes' natural variation (Constitution I: explicit, injectable). */
  seed: number;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface BellPlayerState {
  supported: boolean;
  unlocked: boolean;
  /** The audio context is running: gestures are no longer needed. */
  readonly ready: boolean;
  /** The sample is decoded. */
  loaded: boolean;
  /** Ringing (trot or idle) and not failed; the fade-out counts as stopped. */
  readonly playing: boolean;
  mode: BellMode;
  /** Shakes scheduled so far. */
  shakes: number;
  /** The sample failed to load or decode: silent until reload. */
  failed: boolean;
}

export interface BellPlayer {
  /**
   * Call from every user gesture until `state.ready`: creates the audio graph and starts loading
   * the sample once, and (on each call) resumes the context with a silent buffer, which iOS only
   * allows in a gesture.
   */
  unlock(): void;
  /** Trot, idle jingle, or fade out to silence. */
  setMode(mode: BellMode): void;
  /** Stop at once, without the fade (page hidden). */
  pauseNow(): void;
  /** Target distance gain, applied smoothly while playing. */
  setGain(gain: number): void;
  /** Stop everything and close the audio context; the player is dead afterwards. */
  dispose(): void;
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
  seed: Date.now() >>> 0,
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => {
    window.clearTimeout(id);
  },
});

interface Voice {
  source: BufferSourceLike;
  gain: GainNodeLike;
}

export function createBellPlayer(url: string, deps: BellDeps = browserBellDeps()): BellPlayer {
  const rng = createRng(deps.seed);
  let context: BellAudioContext | null = null;
  let master: GainNodeLike | null = null;
  let buffer: unknown = null;
  let disposed = false;
  let targetGain = 0;
  let tickTimer: number | null = null;
  let fadeTimer: number | null = null;
  /** The next shake, planned but not yet inside the look-ahead window. */
  let pending: Shake | null = null;
  let lastTime: number | null = null;
  /** Shakes in the current mode, for the trot's accent. */
  let index = 0;
  const voices = new Set<Voice>();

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
    shakes: 0,
    failed: false,
  };

  const rampTo = (value: number) => {
    if (!context || !master) return;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(value, context.currentTime, GAIN_TIME_CONSTANT_S);
  };

  const release = (voice: Voice) => {
    voices.delete(voice);
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
  };

  const stopAll = () => {
    for (const voice of [...voices]) {
      try {
        voice.source.stop();
      } catch {
        // Already stopped.
      }
      release(voice);
    }
  };

  const resetPlan = () => {
    pending = null;
    lastTime = null;
    index = 0;
  };

  const cancelTimer = (id: number | null) => {
    if (id !== null) deps.clearTimeout(id);
  };

  const ring = (shake: Shake) => {
    if (!context || !master) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = shake.rate;
    const gain = context.createGain();
    gain.gain.value = shake.gain;
    source.connect(gain);
    gain.connect(master);
    const voice: Voice = { source, gain };
    source.onended = () => {
      release(voice);
    };
    voices.add(voice);
    source.start(Math.max(shake.time, context.currentTime));
    state.shakes++;
  };

  const schedule = () => {
    if (!context || buffer === null) return;
    const now = context.currentTime;
    for (;;) {
      pending ??= planShake(state.mode, lastTime, now, rng, index);
      if (!pending || pending.time > now + LOOKAHEAD_S) return;
      ring(pending);
      lastTime = pending.time;
      index++;
      pending = null;
    }
  };

  const tick = () => {
    tickTimer = null;
    if (disposed || !state.playing) return;
    schedule();
    tickTimer = deps.setTimeout(tick, TICK_MS);
  };

  const fail = () => {
    state.failed = true;
    state.mode = 'silent';
    cancelTimer(tickTimer);
    tickTimer = null;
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

  const load = () => {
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
      const wasPlaying = state.playing;
      state.mode = mode;
      // Each change replans from now: the new rhythm starts within one tick (SC-004).
      resetPlan();
      if (mode === 'silent') {
        cancelTimer(tickTimer);
        tickTimer = null;
        rampTo(0);
        cancelTimer(fadeTimer);
        fadeTimer = deps.setTimeout(() => {
          fadeTimer = null;
          if (!state.playing) stopAll();
        }, FADE_OUT_MS);
        return;
      }
      cancelTimer(fadeTimer);
      fadeTimer = null;
      if (!wasPlaying) rampTo(targetGain);
      tickTimer ??= deps.setTimeout(tick, 0);
    },
    pauseNow() {
      if (disposed) return;
      state.mode = 'silent';
      resetPlan();
      cancelTimer(tickTimer);
      tickTimer = null;
      cancelTimer(fadeTimer);
      fadeTimer = null;
      rampTo(0);
      stopAll();
    },
    setGain(gain) {
      const clamped = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 0;
      if (clamped === targetGain) return;
      targetGain = clamped;
      if (state.playing) rampTo(targetGain);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelTimer(tickTimer);
      cancelTimer(fadeTimer);
      tickTimer = null;
      fadeTimer = null;
      stopAll();
      state.mode = 'silent';
      if (context) void context.close().catch(() => undefined);
    },
  };
}
