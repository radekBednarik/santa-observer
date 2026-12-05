// Preview controls (FR-023, FR-025): a clearly labelled banner with the simulated journey time,
// speed (1x/60x/600x), pause/resume, restart and exit.
import { useState } from 'react';
import { PREVIEW_SPEEDS, type PreviewSpeed } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { formatLocalTime } from './format.ts';

export function PreviewControls() {
  const clock = useAppStore((s) => s.previewClock);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  // Mirror the clock's speed/paused state so the buttons re-render on change.
  const [speed, setSpeed] = useState<PreviewSpeed>(clock?.speed ?? 60);
  const [paused, setPaused] = useState(false);
  if (!clock) return null;

  return (
    <section className="preview-banner" data-testid="preview-banner" aria-label="Preview controls">
      <p className="preview-label">
        <strong>Preview</strong> ·{' '}
        <span data-testid="preview-time">{nowUtc === null ? '' : formatLocalTime(nowUtc)}</span>
      </p>
      <div className="preview-buttons" role="group" aria-label="Preview speed">
        {PREVIEW_SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            data-testid={`preview-speed-${String(s)}`}
            onClick={() => {
              clock.setSpeed(s);
              setSpeed(s);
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
            setPaused(!paused);
          }}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          data-testid="preview-restart"
          onClick={() => {
            clock.restart();
            setPaused(false);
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
