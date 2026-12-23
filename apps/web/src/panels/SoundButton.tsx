import { useAppStore } from '../app/store.ts';
import { isAudioSupported } from '../audio/bellPlayer.ts';
import { useBringer } from '../bringer/useBringer.ts';

/**
 * Bells and effects on or off (specs/007 FR-009, specs/008 FR-007, specs/027 FR-015); the music has
 * its own button. A speaker icon: sound waves when on, a cross when off.
 * Hidden when the browser cannot play audio at all.
 */
export function SoundButton() {
  const bringer = useBringer();
  const sound = useAppStore((s) => s.sound);
  if (!isAudioSupported()) return null;
  return (
    <button
      type="button"
      className="sound-button"
      aria-pressed={sound}
      aria-label="Bells and effects"
      title={`${bringer.soundName} and effects ${sound ? 'on' : 'off'}`}
      data-testid="sound-button"
      onClick={() => {
        useAppStore.getState().setSound(!sound);
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {sound ? (
          <path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M16 9l5 6M21 9l-5 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
      </svg>
    </button>
  );
}
