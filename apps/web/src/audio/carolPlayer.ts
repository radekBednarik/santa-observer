// Carol playback through Web Audio (specs/007 research R6): a streamed media element feeding a
// gain node, so volume works on iOS Safari too (it ignores HTMLMediaElement.volume). Nothing is
// created before unlock() (called from the first user interaction, for autoplay policies).
// Failures never throw: a bad track is skipped, and if every track fails the player goes quiet.

/** Gain time constant in seconds: changes settle in about half a second (FR-012). */
const GAIN_TIME_CONSTANT_S = 0.15;
/** How long the fade-out runs before the element is paused. */
const FADE_OUT_MS = 400;
/** After a refused play(), wait this long (or for a gesture) before asking again. */
const RETRY_MS = 1000;

interface GainParam {
  setTargetAtTime(value: number, startTime: number, timeConstant: number): unknown;
  cancelScheduledValues(startTime: number): unknown;
}

interface AudioNodeLike {
  connect(destination: unknown): unknown;
}

export interface AudioContextLike {
  readonly currentTime: number;
  /** 'running' once audio can be heard (after resume() inside a user gesture). */
  readonly state: string;
  close(): Promise<void>;
  readonly destination: unknown;
  resume(): Promise<void>;
  createMediaElementSource(element: never): AudioNodeLike;
  createGain(): AudioNodeLike & { gain: GainParam };
}

export interface MediaElementLike {
  src: string;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'ended' | 'error' | 'playing', listener: () => void): void;
}

export interface AudioDeps {
  /** null when the browser has no Web Audio. */
  createContext(): AudioContextLike | null;
  createElement(): MediaElementLike;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface CarolPlayerState {
  supported: boolean;
  unlocked: boolean;
  /** The audio context is running: gestures are no longer needed. */
  ready: boolean;
  /** Asked to play and not failed (the fade-out counts as stopped). */
  playing: boolean;
  /** URL of the current track, or null before the first play. */
  track: string | null;
  /** Every track failed to load: silent until reload. */
  failed: boolean;
}

export interface CarolPlayer {
  /**
   * Call from every user gesture until `state.ready`: creates the audio graph once, and (again
   * on each call) resumes the context and primes the element, which iOS only allows in a gesture.
   */
  unlock(): void;
  setPlaying(on: boolean): void;
  /** Stop at once, without the fade (page hidden). */
  pauseNow(): void;
  /** Release the element and close the audio context; the player is dead afterwards. */
  dispose(): void;
  /** Target gain, applied smoothly while playing. */
  setGain(gain: number): void;
  readonly state: Readonly<CarolPlayerState>;
}

type ContextConstructor = new () => AudioContextLike;

/** Whether this browser can play the carols at all. */
export function isAudioSupported(): boolean {
  const scope = globalThis as { AudioContext?: unknown; webkitAudioContext?: unknown };
  return typeof scope.AudioContext === 'function' || typeof scope.webkitAudioContext === 'function';
}

export const browserAudioDeps: AudioDeps = {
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
  createElement: () => new Audio(),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => {
    window.clearTimeout(id);
  },
};

export function createCarolPlayer(
  urls: readonly string[],
  deps: AudioDeps = browserAudioDeps,
): CarolPlayer {
  let context: AudioContextLike | null = null;
  let disposed = false;
  const state: CarolPlayerState = {
    supported: true,
    unlocked: false,
    get ready() {
      return context?.state === 'running';
    },
    playing: false,
    track: null,
    failed: false,
  };
  let element: MediaElementLike | null = null;
  let gainParam: GainParam | null = null;
  let index = 0;
  let failuresInARow = 0;
  let targetGain = 0;
  let pauseTimer: number | null = null;
  /** The URL given to the element (its `src` reads back absolute, so compare with this). */
  let loaded: string | null = null;

  const load = (url: string) => {
    if (!element || loaded === url) return;
    element.src = url;
    loaded = url;
  };

  const rampTo = (value: number) => {
    if (!context || !gainParam) return;
    gainParam.cancelScheduledValues(context.currentTime);
    gainParam.setTargetAtTime(value, context.currentTime, GAIN_TIME_CONSTANT_S);
  };

  const cancelPause = () => {
    if (pauseTimer !== null) deps.clearTimeout(pauseTimer);
    pauseTimer = null;
  };

  let playAttempt = 0;
  /** A play() was refused: wait for a gesture (unlock) or RETRY_MS before trying again. */
  let refused = false;
  let retryTimer: number | null = null;
  const cancelRetry = () => {
    if (retryTimer !== null) deps.clearTimeout(retryTimer);
    retryTimer = null;
  };

  const startCurrent = () => {
    if (!element || !context) return;
    const url = urls[index];
    if (url === undefined) return;
    load(url);
    state.track = url;
    // Autoplay refusals and aborted loads surface as rejected promises: never unhandled. A
    // refusal while still wanted clears `playing`, so the next frame (or gesture) asks again.
    void context.resume().catch(() => undefined);
    const attempt = ++playAttempt;
    void element.play().catch(() => {
      // Only the latest request counts: an older one aborted by pause() must not stop a newer.
      if (disposed || attempt !== playAttempt || !state.playing) return;
      state.playing = false;
      refused = true;
      cancelRetry();
      retryTimer = deps.setTimeout(() => {
        retryTimer = null;
        refused = false;
      }, RETRY_MS);
    });
  };

  /** In a gesture: start and stop the element once at zero gain so iOS lets it play later. */
  const prime = () => {
    if (!element) return;
    load(urls[index] ?? '');
    void element.play().catch(() => undefined);
    if (!state.playing) element.pause();
  };

  const advance = () => {
    if (disposed) return;
    index = (index + 1) % urls.length;
    if (state.playing) startCurrent();
    else load(urls[index] ?? '');
  };

  const onError = () => {
    if (disposed) return;
    failuresInARow++;
    if (failuresInARow >= urls.length) {
      state.failed = true;
      state.playing = false;
      cancelPause();
      rampTo(0);
      element?.pause();
      return;
    }
    advance();
  };

  return {
    state,
    unlock() {
      if (disposed || !state.supported) return;
      // A gesture is the moment a refused play may succeed.
      refused = false;
      cancelRetry();
      if (state.unlocked) {
        if (!state.ready && context) {
          void context.resume().catch(() => undefined);
          prime();
        }
        return;
      }
      try {
        context = deps.createContext();
        if (!context || urls.length === 0) {
          state.supported = false;
          return;
        }
        element = deps.createElement();
        element.preload = 'none';
        element.addEventListener('ended', advance);
        element.addEventListener('error', onError);
        element.addEventListener('playing', () => {
          failuresInARow = 0;
        });
        const gain = context.createGain();
        gainParam = gain.gain;
        gainParam.setTargetAtTime(0, context.currentTime, GAIN_TIME_CONSTANT_S);
        context.createMediaElementSource(element as never).connect(gain);
        gain.connect(context.destination);
        void context.resume().catch(() => undefined);
        state.unlocked = true;
        prime();
      } catch {
        state.supported = false;
        context = null;
        element = null;
      }
    },
    setPlaying(on) {
      if (disposed || !state.unlocked || state.failed) return;
      if (on) {
        cancelPause();
        if (!state.playing && !refused) {
          state.playing = true;
          startCurrent();
        }
        if (state.playing) rampTo(targetGain);
        return;
      }
      if (!state.playing) return;
      state.playing = false;
      rampTo(0);
      cancelPause();
      pauseTimer = deps.setTimeout(() => {
        pauseTimer = null;
        if (!state.playing) element?.pause();
      }, FADE_OUT_MS);
    },
    pauseNow() {
      cancelPause();
      state.playing = false;
      rampTo(0);
      element?.pause();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelPause();
      cancelRetry();
      state.playing = false;
      if (element) {
        element.pause();
        element.src = '';
      }
      loaded = null;
      if (context) void context.close().catch(() => undefined);
    },
    setGain(gain) {
      const clamped = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 0;
      if (clamped === targetGain) return;
      targetGain = clamped;
      if (state.playing) rampTo(targetGain);
    },
  };
}
