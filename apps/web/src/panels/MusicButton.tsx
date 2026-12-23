import { useAppStore } from '../app/store.ts';
import { isAudioSupported } from '../audio/bellPlayer.ts';

/**
 * Background music on or off (specs/027 FR-008). Two joined notes, crossed out when off. Hidden when
 * the browser cannot play audio at all.
 */
export function MusicButton() {
  const music = useAppStore((s) => s.music);
  if (!isAudioSupported()) return null;
  return (
    <button
      type="button"
      className="sound-button music-button"
      aria-pressed={music}
      aria-label="Music"
      title={music ? 'Music on' : 'Music off'}
      data-testid="music-button"
      onClick={() => {
        useAppStore.getState().setMusic(!music);
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M9 17.5V5.5l10-2v12" fill="none" stroke="currentColor" strokeWidth="2" />
        <ellipse cx="6.5" cy="17.5" rx="2.8" ry="2.3" fill="currentColor" />
        <ellipse cx="16.5" cy="15.5" rx="2.8" ry="2.3" fill="currentColor" />
        {!music && (
          <path d="M3 21 21 3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
