// Details of the refreshment stand selected on the map (specs/016 FR-012), like StopDetails.
import { useEffect } from 'react';
import { refreshmentTimes, seasonYear } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { formatLocalTime } from './format.ts';
import { useBringer } from '../bringer/useBringer.ts';
import { standName } from './refreshmentText.ts';

export function StandDetails() {
  const bringer = useBringer();
  const who = useAppStore((s) => s.bringer);
  const index = useAppStore((s) => s.selectedStandIndex);
  const route = useAppStore((s) => s.route);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);

  // Escape closes the card, unless it is closing a modal dialog on top (the guide, About).
  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      useAppStore.getState().selectStand(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [index]);

  if (index === null || !route || nowUtc === null) return null;
  const stand = route.refreshments?.[index];
  const time = refreshmentTimes(route, seasonYear(nowUtc))[index];
  if (stand?.kind !== 'pit-stop' || !time) return null;
  const name = standName(stand, who);
  const used = nowUtc >= time.endUtc;

  return (
    <section className="stop-details" data-testid="stand-details" aria-label={`Stand: ${name}`}>
      <button
        type="button"
        className="close"
        aria-label="Close stand details"
        onClick={() => {
          useAppStore.getState().selectStand(null);
        }}
      >
        ×
      </button>
      <h2>
        {name}, {stand.country}
      </h2>
      <dl className="info-facts">
        <div>
          <dt>Kind</dt>
          <dd data-testid="stand-kind">Pit stop for a mug of {bringer.drink}</dd>
        </div>
        <div>
          <dt>{used ? `${bringer.name} stopped at` : `${bringer.name} stops at`}</dt>
          <dd data-testid="stand-time">{formatLocalTime(time.startUtc)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd data-testid="stand-status">{used ? 'Visited' : 'Upcoming'}</dd>
        </div>
      </dl>
      <p className="hint">Times are shown in your time zone.</p>
    </section>
  );
}
