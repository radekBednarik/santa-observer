import { useAppStore } from '../app/store.ts';
import { usePhoneLayout } from './phoneLayout.ts';

/**
 * Landmark tiles that open by themselves, on or off (specs/022 FR-007): a monument, crossed out when
 * off. Only where they work: on the globe, outside the phone layout.
 */
export function AutoLandmarksButton() {
  const on = useAppStore((s) => s.autoLandmarks);
  const globe = useAppStore((s) => s.view === '3d');
  const phone = usePhoneLayout();
  if (!globe || phone) return null;
  return (
    <button
      type="button"
      className="snow-button auto-landmarks-button"
      aria-pressed={on}
      aria-label="Automatic landmark tiles"
      title={`Automatic landmark tiles ${on ? 'on' : 'off'}`}
      data-testid="auto-landmarks-button"
      onClick={() => {
        useAppStore.getState().setAutoLandmarks(!on);
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 9 12 4l8 5z" />
          <path d="M6.5 12v5M12 12v5M17.5 12v5M4 20h16" />
        </g>
        {!on && (
          <path d="M4 20 20 4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
