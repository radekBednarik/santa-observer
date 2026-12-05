// Preview controls (FR-023, FR-025): a clearly labelled banner with the simulated journey time,
// speed (1x/60x/600x), pause/resume, restart and exit.
import { useReducer, useRef } from 'react';
import { PREVIEW_SPEEDS } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { formatLocalTime } from './format.ts';
import { usePublishedHeight } from './useSheetHeight.ts';

export function PreviewControls() {
  const clock = useAppStore((s) => s.previewClock);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  // Speed and pause state are read from the clock itself (never mirrored, so a new preview can't
  // show the previous one's state); `rerender` refreshes the buttons right after a change.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const ref = useRef<HTMLElement>(null);
  // Other overlays move down by the banner's height so it never covers them.
  usePublishedHeight(ref, clock !== null, '--banner-height');
  if (!clock) return null;
  const paused = clock.status === 'paused';

  return (
    <section
      ref={ref}
      className="preview-banner"
      data-testid="preview-banner"
      aria-label="Preview controls"
    >
      <p className="preview-label">
        <strong>Preview</strong> ·{' '}
        <span data-testid="preview-time">{nowUtc === null ? '' : formatLocalTime(nowUtc)}</span>
      </p>
      <div className="preview-buttons" role="group" aria-label="Preview speed">
        {PREVIEW_SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={clock.speed === s}
            data-testid={`preview-speed-${String(s)}`}
            onClick={() => {
              clock.setSpeed(s);
              rerender();
            }}
          >
            {s}x
          </button>
        ))}
      </div>
      <div className="preview-buttons">
        <button
          type="button"
          data-testid="preview-pause"
          onClick={() => {
            if (paused) clock.play();
            else clock.pause();
            rerender();
          }}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          data-testid="preview-restart"
          onClick={() => {
            clock.restart();
            rerender();
          }}
        >
          Restart
        </button>
        <button
          type="button"
          data-testid="preview-exit"
          onClick={() => {
            useAppStore.getState().exitPreview();
          }}
        >
          Exit preview
        </button>
      </div>
    </section>
  );
}

/** "Watch preview" button for the countdown and summary panels (outside the live window). */
export function WatchPreviewButton() {
  const mode = useAppStore((s) => s.mode);
  if (mode !== 'live') return null;
  return (
    <button
      type="button"
      className="link-button"
      data-testid="preview-start"
      onClick={() => {
        useAppStore.getState().startPreview();
      }}
    >
      Watch a preview of the journey
    </button>
  );
}
