// Details of the stop selected on the map (FR-014).
import { useEffect } from 'react';
import { arrivalUtc, seasonYear } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { formatGifts, formatLocalTime } from './format.ts';
import { useBringer } from '../bringer/useBringer.ts';

export function StopDetails() {
  const bringer = useBringer();
  const index = useAppStore((s) => s.selectedStopIndex);
  const route = useAppStore((s) => s.route);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);

  // Escape closes the card, unless it is closing a modal dialog on top (the guide, About).
  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      // A held key repeats after the dialog has closed: only a fresh press counts.
      if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      useAppStore.getState().selectStop(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [index]);

  if (index === null || !route || !snapshot || nowUtc === null) return null;
  const stop = route.stops[index];
  if (!stop) return null;

  const arrival = arrivalUtc(route, seasonYear(nowUtc), index);
  const visited = index < snapshot.stopsVisited;

  return (
    <section className="stop-details" data-testid="stop-details" aria-label={`Stop: ${stop.name}`}>
      <button
        type="button"
        className="close"
        aria-label="Close stop details"
        onClick={() => {
          useAppStore.getState().selectStop(null);
        }}
      >
        ×
      </button>
      <h2>
        {stop.name}, {stop.country}
      </h2>
      <dl className="info-facts">
        <div>
          <dt>{visited ? `${bringer.name} visited at` : `${bringer.name} arrives at`}</dt>
          <dd data-testid="stop-arrival">{formatLocalTime(arrival)}</dd>
        </div>
        <div>
          <dt>Gifts</dt>
          <dd data-testid="stop-gifts">{formatGifts(stop.gifts)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd data-testid="stop-status">{visited ? 'Visited' : 'Upcoming'}</dd>
        </div>
      </dl>
      <p className="hint">Times are shown in your time zone.</p>
    </section>
  );
}
