// Jingle bells while Santa is out (specs/008): unlocks audio on the first interaction, then on
// every frame sets the volume from the camera's distance to Santa and the mode from his phase
// (full loop in flight, softer loop at a stop). Audio is display only: it never feeds back into the
// journey. With Ježíšek chosen, his little bell rings instead (specs/012 FR-016): soft single
// rings in flight and three strikes on each arrival. Refreshments add a propeller drone and a sip
// (specs/016 FR-024, FR-025) on the same context, gated the same way.
import { useEffect } from 'react';
import type { Ticker } from '../app/ticker.ts';
import { useAppStore } from '../app/store.ts';
import {
  createBellPlayer,
  isAudioSupported,
  type BellPlayer,
  type BellVoice,
} from './bellPlayer.ts';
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
import { shouldPlay } from './policy.ts';
import { bellMode, type BellMode } from './rhythm.ts';
import { cameraDistanceKm, gainForDistance, STATUS_VIEW_GAIN } from './volume.ts';

/** Read-only audio state for e2e checks (specs/008 contracts/ui-and-debug.md). */
export interface SantaAudioDebug {
  supported: boolean;
  unlocked: boolean;
  enabled: boolean;
  playing: boolean;
  loaded: boolean;
  mode: BellMode;
  /** Copies of the clip started so far. */
  loops: number;
  /** Sleigh bells (Santa) or the little bell (Ježíšek, specs/012). */
  voice: BellVoice;
  /** Little-bell strikes started so far. */
  strikes: number;
  /** The gain the player is heading for (0 while stopped). */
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
        gain: player.state.playing ? targetGain : 0,
        targetGain,
        distanceKm,
        drone: synth?.state.drone ?? false,
        sips: synth?.state.sips ?? 0,
        encounterSounds: encounterSynth?.state.played ?? 0,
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
      if (supported) player.unlock();
      if (!supported || !player.state.supported || player.state.ready) stopListening();
    }
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, true);
    listening = true;

    // Frames stop while the page is hidden, so pause here; the ticker's refresh on return
    // resumes the bells (FR-008).
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      player.pauseNow();
      synth?.stopAll();
      encounterSynth?.stopAll();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Arrivals seen while watching ring the little bell; a jump in time or a switch does not.
    let lastVisited: number | null = null;
    let lastRoute: unknown = null;
    // Refreshment cues compare with the previous frame; a route or bringer switch is a jump.
    let lastFrame: CueFrame | null = null;
    let lastEncounterFrame: EncounterCueFrame | null = null;
    let lastBringer: unknown = null;
    const unsubscribe = ticker.subscribe((state, nowUtc) => {
      if (player.state.ready) stopListening();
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
      lastVisited = state.stopsVisited;
      const camera = cameraProbe.get();
      const distanceKm = camera ? cameraDistanceKm(camera, state.position) : null;
      const targetGain = distanceKm === null ? STATUS_VIEW_GAIN : gainForDistance(distanceKm);
      player.setGain(targetGain);
      const play = shouldPlay({
        supported: supported && player.state.supported && !player.state.failed,
        unlocked: player.state.unlocked,
        enabled: useAppStore.getState().sound,
        visible: document.visibilityState !== 'hidden',
        phase: state.phase,
      });
      player.setMode(bellMode({ play, phase: state.phase }));
      if (arrived) player.arrive();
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
      stopListening();
      document.removeEventListener('visibilitychange', onVisibility);
      synth?.dispose();
      encounterSynth?.dispose();
      player.dispose();
    };
  }, [ticker]);
}
