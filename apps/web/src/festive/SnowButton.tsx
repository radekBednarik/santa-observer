import { useAppStore } from '../app/store.ts';

/**
 * Snowfall on or off (specs/011 FR-026): a snowflake, crossed out when off. The visitor's choice
 * is kept even while reduced motion or low quality holds the snow back (FR-027).
 */
export function SnowButton() {
  const snow = useAppStore((s) => s.snow);
  return (
    <button
      type="button"
      className="snow-button"
      aria-pressed={snow}
      aria-label="Snowfall"
      title={snow ? 'Snowfall on' : 'Snowfall off'}
      data-testid="snow-button"
      onClick={() => {
        useAppStore.getState().setSnow(!snow);
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
          <path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
          <path d="M4 10.3l3.4-.9-.9-3.4M20 13.7l-3.4.9.9 3.4M4 13.7l3.4.9-.9 3.4M20 10.3l-3.4-.9.9-3.4" />
        </g>
        {!snow && (
          <path d="M4 20 20 4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
