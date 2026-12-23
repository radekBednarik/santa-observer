// The background music (specs/027): one track after another, crossfaded, from two audio elements
// ("decks") routed through the bells' audio context. A track is downloaded whole and played from a
// blob: URL, because Safari does not stream from a host without range requests, which Cloudflare's
// static assets are (research R3). The end of a track is watched through the element's own events,
// so nothing runs per frame. Failures never throw and never show: a bad track is skipped, and after
// a whole bad round the player stays quiet until music is wanted again.
import { createPlaylist } from './playlist.ts';

/** About -24 LUFS with the prepared files: background music, below full scale (research R5). */
export const MUSIC_GAIN = 0.6;
export const CROSSFADE_S = 5;
/** The next track is fetched this long before the current one ends. */
export const PRELOAD_S = 30;
/**
 * Gain time constants. In a crossfade the old track goes slowly and the new one comes in sooner, so
 * the music does not dip in between; switching off and back on is quick.
 */
const FADE_IN_TIME_CONSTANT_S = 0.8;
const FADE_OUT_TIME_CONSTANT_S = 2;
const SWITCH_TIME_CONSTANT_S = 0.12;
/** After this the switched-off music is inaudible and its element pauses. */
export const PAUSE_AFTER_MS = 500;

interface NodeLike {
  connect(destination: unknown): unknown;
  disconnect(): void;
}

interface GainLike extends NodeLike {
  gain: {
    value: number;
    setTargetAtTime(value: number, startTime: number, timeConstant: number): unknown;
    cancelScheduledValues(startTime: number): unknown;
  };
}

export interface MusicContext {
  readonly currentTime: number;
  readonly state: string;
  resume(): Promise<void>;
  createGain(): GainLike;
  createMediaElementSource(element: never): NodeLike;
}

/** The part of HTMLAudioElement the player uses. */
export interface MusicElement {
  src: string;
  readonly currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: 'timeupdate' | 'pause' | 'ended' | 'error', listener: () => void): void;
}

export interface MusicDeps {
  /** The shared audio context and its output; null before the first gesture. */
  context(): { ctx: MusicContext; destination: unknown } | null;
  createElement(): MusicElement;
  /** Downloads a track and returns a URL to play it from; rejects on a network or HTTP error. */
  load(url: string, signal: AbortSignal): Promise<string>;
  /** Frees what `load` returned. */
  unload(url: string): void;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export type MusicStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'failed';

export interface MusicTrackRef {
  file: string;
  url: string;
}

export interface MusicPlayer {
  /** Music is on and the page can be heard: start or continue; otherwise fade out and pause. */
  setWanted(wanted: boolean): void;
  /** Call inside user gestures while `needsGesture`: lets both elements play from now on. */
  unlock(): void;
  dispose(): void;
  readonly state: Readonly<{
    status: MusicStatus;
    /** File name of the current track. */
    track: string | null;
    /** Tracks started so far. */
    started: number;
    /** Wanted, but not allowed to play yet, refused later, or paused by the system. */
    needsGesture: boolean;
  }>;
}

interface Deck {
  element: MusicElement;
  source: NodeLike;
  gain: GainLike;
  /** The loaded track, or null; `proven` once it has really played. */
  loaded: { url: string; file: string; started: boolean; proven: boolean } | null;
}

export const browserMusicDeps = (context: MusicDeps['context']): MusicDeps => ({
  context,
  createElement: () => new Audio(),
  async load(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
    return URL.createObjectURL(await response.blob());
  },
  unload: (url) => {
    URL.revokeObjectURL(url);
  },
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => {
    window.clearTimeout(id);
  },
});

/** Whether the bells' context can also play the music (all but test fakes can). */
export function isMusicContext(ctx: object): ctx is MusicContext {
  return 'createMediaElementSource' in ctx;
}

export function createMusicPlayer(
  tracks: readonly [MusicTrackRef, ...MusicTrackRef[]],
  deps: MusicDeps,
  rng: () => number,
  /** `needsGesture` turned true on its own: call unlock() in the next gesture. */
  onNeedsGesture: () => void = () => undefined,
): MusicPlayer {
  const playlist = createPlaylist(tracks, rng);
  const abort = new AbortController();
  let ctx: MusicContext | null = null;
  /** The deck being heard (or to be heard next) and the one fading out or preloading. */
  let current: Deck | null = null;
  let other: Deck | null = null;
  let wanted = false;
  let disposed = false;
  let loading = false;
  let heard = false;
  let blocked = false;
  /** Tracks that failed since the last one that played. */
  let failures = 0;
  let gaveUp = false;
  let pauseTimer: number | null = null;
  let started = 0;

  const status = (): MusicStatus => {
    if (current?.loaded) return wanted ? 'playing' : 'paused';
    if (loading) return 'loading';
    return gaveUp ? 'failed' : 'idle';
  };

  const ramp = (deck: Deck, value: number, timeConstant: number) => {
    if (!ctx) return;
    deck.gain.gain.cancelScheduledValues(ctx.currentTime);
    deck.gain.gain.setTargetAtTime(value, ctx.currentTime, timeConstant);
  };

  const block = () => {
    blocked = true;
    if (wanted) onNeedsGesture();
  };

  const play = (deck: Deck) => {
    deck.element.play().then(
      () => {
        heard = true;
        blocked = false;
      },
      (error: unknown) => {
        // Refused without a gesture: unlock() tries again. An interrupted play() needs nothing, and
        // a broken file also reports through the element's error event.
        if (error instanceof Error && error.name === 'NotAllowedError') block();
      },
    );
  };

  const start = (deck: Deck, timeConstant: number) => {
    if (!deck.loaded) return;
    if (!deck.loaded.started) {
      deck.loaded.started = true;
      started++;
    }
    ramp(deck, MUSIC_GAIN, timeConstant);
    play(deck);
  };

  const empty = (deck: Deck) => {
    if (!deck.loaded) return;
    const { url } = deck.loaded;
    deck.loaded = null;
    deck.element.pause();
    deck.element.removeAttribute('src');
    deck.element.load();
    ramp(deck, 0, SWITCH_TIME_CONSTANT_S);
    deps.unload(url);
  };

  const fill = (deck: Deck) => {
    if (loading || gaveUp || disposed) return;
    loading = true;
    const track = playlist.next();
    deps.load(track.url, abort.signal).then(
      (url) => {
        loading = false;
        if (disposed) {
          deps.unload(url);
          return;
        }
        deck.loaded = { url, file: track.file, started: false, proven: false };
        deck.element.src = url;
        // A preloaded track waits for the crossfade; a late one comes in as soon as it is here.
        if (deck === current && wanted) start(deck, FADE_IN_TIME_CONSTANT_S);
      },
      () => {
        loading = false;
        fail(deck);
      },
    );
  };

  const fail = (deck: Deck) => {
    failures++;
    if (failures >= tracks.length) {
      failures = 0;
      gaveUp = true;
    }
    // Switched off, nothing is requested: go() or the end of the current track fills it later.
    if (wanted) fill(deck);
  };

  const swap = () => {
    [current, other] = [other, current];
  };

  const onTime = (deck: Deck) => {
    const next = other;
    if (deck !== current || !next || !wanted || !deck.loaded) return;
    const left = deck.element.duration - deck.element.currentTime;
    if (!deck.loaded.proven && deck.element.currentTime > 0) {
      deck.loaded.proven = true;
      failures = 0;
    }
    if (!(left <= PRELOAD_S)) return;
    if (!next.loaded) {
      fill(next);
    } else if (left <= CROSSFADE_S) {
      ramp(deck, 0, FADE_OUT_TIME_CONSTANT_S);
      swap();
      start(next, FADE_IN_TIME_CONSTANT_S);
    }
  };

  const onEnded = (deck: Deck) => {
    empty(deck);
    if (deck !== current || !other) return;
    // The next track was not ready for a crossfade: play it now, or as soon as it has loaded.
    const next = other;
    swap();
    if (!wanted) return;
    if (next.loaded) start(next, FADE_IN_TIME_CONSTANT_S);
    else fill(next);
  };

  const onError = (deck: Deck) => {
    if (!deck.loaded) return;
    const fadingOut = deck !== current && deck.loaded.started;
    empty(deck);
    if (fadingOut) return;
    if (deck !== current || !other || other.loaded?.started) {
      fail(deck);
      return;
    }
    // The other deck has the next track, or is loading it: go on with that.
    const next = other;
    swap();
    if (!next.loaded) fail(next);
    else if (wanted) start(next, FADE_IN_TIME_CONSTANT_S);
  };

  /** Paused by the system (a phone call, a media key), not by this player nor by the track's end. */
  const onPause = (deck: Deck) => {
    if (deck !== current || !wanted || !deck.loaded?.started) return;
    if (deck.element.paused && !deck.element.ended) block();
  };

  const createDeck = (context: MusicContext, destination: unknown): Deck => {
    const element = deps.createElement();
    const source = context.createMediaElementSource(element as never);
    const gain = context.createGain();
    const deck: Deck = { element, source, gain, loaded: null };
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(destination);
    element.addEventListener('timeupdate', () => {
      onTime(deck);
    });
    element.addEventListener('pause', () => {
      onPause(deck);
    });
    element.addEventListener('ended', () => {
      onEnded(deck);
    });
    element.addEventListener('error', () => {
      onError(deck);
    });
    return deck;
  };

  const go = () => {
    if (!wanted || !ctx || !current) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    if (current.loaded) start(current, SWITCH_TIME_CONSTANT_S);
    else fill(current);
  };

  const cancelPause = () => {
    if (pauseTimer !== null) deps.clearTimeout(pauseTimer);
    pauseTimer = null;
  };

  /** A track that was fading out is over; a preloaded one stays. */
  const dropOutgoing = () => {
    if (other?.loaded?.started) empty(other);
  };

  return {
    state: {
      get status() {
        return status();
      },
      get track() {
        return current?.loaded?.file ?? null;
      },
      get started() {
        return started;
      },
      get needsGesture() {
        return wanted && (!heard || blocked);
      },
    },
    setWanted(next) {
      if (disposed || next === wanted) return;
      wanted = next;
      cancelPause();
      if (wanted) {
        gaveUp = false;
        failures = 0;
        dropOutgoing();
        go();
        return;
      }
      for (const deck of [current, other]) if (deck) ramp(deck, 0, SWITCH_TIME_CONSTANT_S);
      pauseTimer = deps.setTimeout(() => {
        pauseTimer = null;
        current?.element.pause();
        dropOutgoing();
      }, PAUSE_AFTER_MS);
    },
    unlock() {
      if (disposed || !wanted || (heard && !blocked)) return;
      if (!ctx) {
        const shared = deps.context();
        if (!shared) return;
        ctx = shared.ctx;
        current = createDeck(ctx, shared.destination);
        other = createDeck(ctx, shared.destination);
      }
      // Interrupted during a crossfade: only the new track comes back.
      dropOutgoing();
      // WebKit lets an element play later on its own once play() was called on it in a gesture,
      // even without a file; the pause keeps it from starting by itself when it gets one.
      for (const deck of [current, other]) {
        if (!deck || deck.loaded) continue;
        void deck.element.play().catch(() => undefined);
        deck.element.pause();
      }
      go();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      wanted = false;
      cancelPause();
      abort.abort();
      for (const deck of [current, other]) {
        if (!deck) continue;
        empty(deck);
        deck.source.disconnect();
        deck.gain.disconnect();
      }
    },
  };
}
