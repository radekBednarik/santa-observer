// Jingle bells while Santa is out (specs/008): unlocks audio on the first interaction, then on
// every frame sets the volume from the camera's distance to Santa and the mode from his phase
// (full loop in flight, softer loop at a stop). Audio is display only: it never feeds back into the
// journey.
import { useEffect } from 'react';
import type { Ticker } from '../app/ticker.ts';
import { useAppStore } from '../app/store.ts';
import { createBellPlayer, isAudioSupported, type BellPlayer } from './bellPlayer.ts';
import { cameraProbe } from './cameraProbe.ts';
import { BELL_CREDIT } from './credits.ts';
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
  /** The gain the player is heading for (0 while stopped). */
  gain: number;
  /** The gain the camera distance asks for, whether playing or not. */
  targetGain: number;
  distanceKm: number | null;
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
    const player: BellPlayer = createBellPlayer(BELL_CREDIT.url);
    const publish = (targetGain: number, distanceKm: number | null) => {
      window.__SANTA_AUDIO__ = Object.freeze({
        supported: supported && player.state.supported && !player.state.failed,
        unlocked: player.state.unlocked,
        enabled: useAppStore.getState().sound,
        playing: player.state.playing,
        loaded: player.state.loaded,
        mode: player.state.mode,
        loops: player.state.loops,
        gain: player.state.playing ? targetGain : 0,
        targetGain,
        distanceKm,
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
      if (document.visibilityState === 'hidden') player.pauseNow();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = ticker.subscribe((state) => {
      if (player.state.ready) stopListening();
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
      publish(targetGain, distanceKm);
    });

    return () => {
      unsubscribe();
      stopListening();
      document.removeEventListener('visibilitychange', onVisibility);
      player.dispose();
    };
  }, [ticker]);
}
