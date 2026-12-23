// All the app's sound. Audio unlocks on the first interaction. The background music (specs/027)
// plays whenever it is on and the page is visible, at a steady level, whatever the journey does.
// While the gift-bringer is out, faint bells ring now and then and on arrival and departure (Santa's
// sleigh bells or Ježíšek's little bell, specs/008, 012, 027), following the camera's distance to
// him. Refreshments add a propeller drone and a sip (specs/016 FR-024, FR-025) and encounters their
// own sounds (specs/024), on the same context, gated like the bells. Audio is display only: it
// never feeds back into the journey.
import { useEffect } from 'react';
import type { JourneyPhase } from '@santa/core';
import type { Ticker } from '../app/ticker.ts';
import { useAppStore } from '../app/store.ts';
import { bellMode, type BellMode, type BellVoice } from './bellPattern.ts';
import { createBellPlayer, isAudioSupported, type BellPlayer } from './bellPlayer.ts';
import { cameraProbe } from './cameraProbe.ts';
import {
  createRefreshmentSynth,
  isSynthContext,
  refreshmentCues,
  type CueFrame,
  type RefreshmentSynth,
} from './refreshmentSounds.ts';
import {
  createEncounterSynth,
  encounterCue,
  type EncounterCueFrame,
  type EncounterSynth,
} from './encounterSounds.ts';
import { BELL_CREDIT, LITTLE_BELL_CREDIT } from './credits.ts';
import {
  browserMusicDeps,
  createMusicPlayer,
  isMusicContext,
  type MusicStatus,
} from './musicPlayer.ts';
import { MUSIC_TRACKS } from './musicTracks.ts';
import { shouldPlay } from './policy.ts';
import { bellGain, cameraDistanceKm, gainForDistance, STATUS_VIEW_GAIN } from './volume.ts';
import { mulberry32 } from '../map/model/gifts.ts';

/** Read-only audio state for e2e checks (specs/027 contracts/audio-and-ui.md). */
export interface SantaAudioDebug {
  supported: boolean;
  unlocked: boolean;
  enabled: boolean;
  playing: boolean;
  loaded: boolean;
  mode: BellMode;
  /** Copies of the jingle-bell clip started so far. */
  loops: number;
  /** Sleigh bells (Santa) or the little bell (Ježíšek, specs/012). */
  voice: BellVoice;
  /** Little-bell strikes started so far. */
  strikes: number;
  /** The bells' gain (0 while stopped). */
  gain: number;
  /** The gain the camera distance asks for, whether playing or not. */
  targetGain: number;
  distanceKm: number | null;
  /** The refreshment propeller drone is sounding (specs/016). */
  drone: boolean;
  /** Refreshment sips started so far (specs/016). */
  sips: number;
  /** Encounter sounds played so far (specs/024). */
  encounterSounds: number;
  /** The background music (specs/027). */
  music: {
    enabled: boolean;
    status: MusicStatus;
    /** File name of the current track. */
    track: string | null;
    /** Tracks started so far. */
    started: number;
  };
}

declare global {
  interface Window {
    __SANTA_AUDIO__?: Readonly<SantaAudioDebug>;
  }
}

/** iOS unlocks audio on touchend and click only; desktop browsers on any of these. */
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

export function useSleighBells(ticker: Ticker | null): void {
  useEffect(() => {
    if (!ticker) return;
    const supported = isAudioSupported();
    const player: BellPlayer = createBellPlayer(BELL_CREDIT.url, undefined, {
      littleBellUrl: LITTLE_BELL_CREDIT.url,
    });
    const music = createMusicPlayer(
      MUSIC_TRACKS,
      browserMusicDeps(() => {
        const shared = player.context();
        return shared && isMusicContext(shared.ctx)
          ? { ctx: shared.ctx, destination: shared.destination }
          : null;
      }),
      // A different order on every visit.
      mulberry32(Date.now()),
      () => {
        listen();
      },
    );
    // Built lazily on the bell player's context once it exists (after the first gesture).
    let synth: RefreshmentSynth | null = null;
    const ensureSynth = (): RefreshmentSynth | null => {
      if (synth) return synth;
      const shared = player.context();
      if (!shared || !isSynthContext(shared.ctx)) return null;
      synth = createRefreshmentSynth(shared.ctx, shared.destination);
      return synth;
    };
    // Encounter sounds (specs/024 FR-014), on the same context.
    let encounterSynth: EncounterSynth | null = null;
    const ensureEncounterSynth = (): EncounterSynth | null => {
      if (encounterSynth) return encounterSynth;
      const shared = player.context();
      if (!shared || !isSynthContext(shared.ctx)) return null;
      encounterSynth = createEncounterSynth(shared.ctx, shared.destination);
      return encounterSynth;
    };
    const publish = (targetGain: number, distanceKm: number | null) => {
      window.__SANTA_AUDIO__ = Object.freeze({
        supported: supported && player.state.supported && !player.state.failed,
        unlocked: player.state.unlocked,
        enabled: useAppStore.getState().sound,
        playing: player.state.playing,
        loaded: player.state.loaded,
        mode: player.state.mode,
        loops: player.state.loops,
        voice: player.state.voice,
        strikes: player.state.strikes,
        gain: player.state.playing ? bellGain(targetGain) : 0,
        targetGain,
        distanceKm,
        drone: synth?.state.drone ?? false,
        sips: synth?.state.sips ?? 0,
        encounterSounds: encounterSynth?.state.played ?? 0,
        music: {
          enabled: useAppStore.getState().music,
          status: music.state.status,
          track: music.state.track,
          started: music.state.started,
        },
      });
    };

    // Listen to gestures until the audio context really runs: on iOS the first pointerdown is
    // not enough, a later touchend or click is (specs/007, review of bc6e1e0).
    let listening = false;
    const stopListening = () => {
      if (!listening) return;
      listening = false;
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true);
    };
    function unlock() {
      if (supported) {
        player.unlock();
        watchContext();
        music.unlock();
      }
      stopWhenUnlocked();
    }
    // A phone call can take the audio away without hiding the page: the next gesture resumes it.
    let watched: EventTarget | null = null;
    const onContextState = () => {
      if (!player.state.ready) listen();
    };
    function watchContext() {
      const ctx = player.context()?.ctx;
      if (watched || !(ctx instanceof EventTarget)) return;
      watched = ctx;
      watched.addEventListener('statechange', onContextState);
    }
    /** Nothing (more) needs a gesture: both the audio context and the music may play. */
    function stopWhenUnlocked() {
      if (!supported || !player.state.supported) stopListening();
      else if (player.state.ready && !music.state.needsGesture) stopListening();
    }
    const listen = () => {
      if (listening) return;
      listening = true;
      for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, true);
    };
    listen();

    const syncMusic = () => {
      const { status, music: on } = useAppStore.getState();
      // Not before the saved choice is known.
      music.setWanted(status === 'ready' && on && document.visibilityState !== 'hidden');
      // Switched on by the button's own click, or back from a phone call that took the audio away:
      // this may be a gesture already, and if it is not, the next one will do.
      if (player.state.unlocked && music.state.needsGesture) music.unlock();
      if (music.state.needsGesture || (player.state.unlocked && !player.state.ready)) listen();
    };
    syncMusic();
    const unsubscribeMusic = useAppStore.subscribe((state, previous) => {
      if (state.music !== previous.music || state.status !== previous.status) syncMusic();
    });

    // Frames stop while the page is hidden, so pause here; the ticker's refresh on return
    // resumes the bells (FR-008).
    const onVisibility = () => {
      syncMusic();
      if (document.visibilityState !== 'hidden') return;
      player.pauseNow();
      synth?.stopAll();
      encounterSynth?.stopAll();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Arrivals and departures seen while watching ring the bells; a jump in time or a switch does not.
    let lastVisited: number | null = null;
    let lastPhase: JourneyPhase | null = null;
    let lastRoute: unknown = null;
    // Refreshment cues compare with the previous frame; a route or bringer switch is a jump.
    let lastFrame: CueFrame | null = null;
    let lastEncounterFrame: EncounterCueFrame | null = null;
    let lastBringer: unknown = null;
    const unsubscribe = ticker.subscribe((state, nowUtc) => {
      if (listening) stopWhenUnlocked();
      const store = useAppStore.getState();
      player.setVoice(store.bringer === 'jezisek' ? 'little-bell' : 'sleigh');
      const switched = store.route !== lastRoute || store.bringer !== lastBringer;
      if (store.route !== lastRoute) {
        lastRoute = store.route;
        lastVisited = null;
      }
      lastBringer = store.bringer;
      const arrived =
        lastVisited !== null && state.stopsVisited === lastVisited + 1 && state.phase === 'at-stop';
      const departed =
        lastVisited === state.stopsVisited &&
        lastPhase === 'at-stop' &&
        state.phase === 'in-flight';
      lastVisited = state.stopsVisited;
      lastPhase = state.phase;
      const camera = cameraProbe.get();
      const distanceKm = camera ? cameraDistanceKm(camera, state.position) : null;
      const targetGain = distanceKm === null ? STATUS_VIEW_GAIN : gainForDistance(distanceKm);
      player.setGain(bellGain(targetGain));
      const play = shouldPlay({
        supported: supported && player.state.supported && !player.state.failed,
        unlocked: player.state.unlocked,
        enabled: useAppStore.getState().sound,
        visible: document.visibilityState !== 'hidden',
        phase: state.phase,
      });
      player.setMode(bellMode({ play, phase: state.phase }));
      if (arrived) player.cue('arrival');
      if (departed) player.cue('departure');
      const frame: CueFrame = { refreshment: state.refreshment, nowUtc };
      const cues = refreshmentCues({
        prev: lastFrame,
        next: frame,
        bringer: store.bringer,
        switched,
      });
      lastFrame = frame;
      const sounds = ensureSynth();
      if (sounds) {
        // Sound off, a hidden page or the end of the air drop all fade the drone (FR-025).
        sounds.setDrone(play && cues.drone, targetGain);
        if (play && cues.sip) sounds.sip(targetGain);
      }
      const encounterFrame: EncounterCueFrame = { encounter: state.encounter, nowUtc };
      const kind = encounterCue(lastEncounterFrame, encounterFrame, switched);
      lastEncounterFrame = encounterFrame;
      if (play && kind) ensureEncounterSynth()?.play(kind, targetGain);
      publish(targetGain, distanceKm);
    });

    return () => {
      unsubscribe();
      unsubscribeMusic();
      stopListening();
      watched?.removeEventListener('statechange', onContextState);
      document.removeEventListener('visibilitychange', onVisibility);
      synth?.dispose();
      encounterSynth?.dispose();
      music.dispose();
      player.dispose();
    };
  }, [ticker]);
}
