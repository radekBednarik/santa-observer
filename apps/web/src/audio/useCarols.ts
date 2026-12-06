// Carols while Santa is out (specs/007 US2): unlocks audio on the first interaction, then on
// every frame sets the volume from the camera's distance to Santa and plays or stops by the
// play policy. Audio is display only: it never feeds back into the journey.
import { useEffect } from 'react';
import type { Ticker } from '../app/ticker.ts';
import { useAppStore } from '../app/store.ts';
import { cameraProbe } from './cameraProbe.ts';
import { createCarolPlayer, isAudioSupported, type CarolPlayer } from './carolPlayer.ts';
import { CAROL_CREDITS } from './credits.ts';
import { shouldPlay } from './policy.ts';
import { cameraDistanceKm, gainForDistance, STATUS_VIEW_GAIN } from './volume.ts';

/** Read-only audio state for e2e checks (contracts/core-and-ui.md). */
export interface SantaAudioDebug {
  supported: boolean;
  unlocked: boolean;
  enabled: boolean;
  playing: boolean;
  /** The gain the player is heading for (0 while stopped). */
  gain: number;
  /** The gain the camera distance asks for, whether playing or not. */
  targetGain: number;
  distanceKm: number | null;
  track: string | null;
}

declare global {
  interface Window {
    __SANTA_AUDIO__?: Readonly<SantaAudioDebug>;
  }
}

const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend'] as const;

export function useCarols(ticker: Ticker | null): void {
  useEffect(() => {
    if (!ticker) return;
    const supported = isAudioSupported();
    const player: CarolPlayer = createCarolPlayer(CAROL_CREDITS.map((credit) => credit.url));
    const publish = (targetGain: number, distanceKm: number | null) => {
      window.__SANTA_AUDIO__ = Object.freeze({
        supported: supported && player.state.supported,
        unlocked: player.state.unlocked,
        enabled: useAppStore.getState().sound,
        playing: player.state.playing,
        gain: player.state.playing ? targetGain : 0,
        targetGain,
        distanceKm,
        track: player.state.track,
      });
    };

    const unlock = () => {
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true);
      if (supported) player.unlock();
    };
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, true);

    // Frames stop while the page is hidden, so pause here; the ticker's refresh on return
    // resumes playback (FR-014).
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') player.setPlaying(false);
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = ticker.subscribe((state) => {
      const camera = cameraProbe.get();
      const distanceKm = camera ? cameraDistanceKm(camera, state.position) : null;
      const targetGain = distanceKm === null ? STATUS_VIEW_GAIN : gainForDistance(distanceKm);
      player.setGain(targetGain);
      player.setPlaying(
        shouldPlay({
          supported: supported && player.state.supported,
          unlocked: player.state.unlocked,
          enabled: useAppStore.getState().sound,
          visible: document.visibilityState !== 'hidden',
          phase: state.phase,
        }),
      );
      publish(targetGain, distanceKm);
    });

    return () => {
      unsubscribe();
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true);
      document.removeEventListener('visibilitychange', onVisibility);
      player.setPlaying(false);
    };
  }, [ticker]);
}
