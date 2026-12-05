// Before departure (FR-017): Santa at the North Pole and a live countdown. The ticker's phase
// change to 'in-flight' swaps this for the live info panel automatically.
import { useAppStore } from '../app/store.ts';
import { formatCountdown, formatLocalTime } from './format.ts';

export function Countdown() {
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  if (snapshot?.phase !== 'pre-departure' || nowUtc === null) return null;
  return (
    <section className="info-panel" data-testid="countdown" aria-label="Countdown to departure">
      <h2 className="info-headline">Santa is getting ready at the North Pole</h2>
      <p className="countdown-label">He sets off in</p>
      <p className="countdown-time" data-testid="countdown-time">
        {formatCountdown(snapshot.departureUtc - nowUtc)}
      </p>
      <p className="hint">Departure: {formatLocalTime(snapshot.departureUtc)} (your time)</p>
    </section>
  );
}
