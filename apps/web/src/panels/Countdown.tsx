// Before departure (FR-017): Santa at the North Pole and a live countdown. The ticker's phase
// change to 'in-flight' swaps this for the live info panel automatically.
import { useRef } from 'react';
import { useAppStore } from '../app/store.ts';
import { useSheetHeight } from './useSheetHeight.ts';
import { formatCountdown, formatLocalTime } from './format.ts';
import { WatchPreviewButton } from './PreviewControls.tsx';
import { useBringer } from '../bringer/useBringer.ts';
import { nextRefreshmentLabel } from './refreshmentText.ts';

export function Countdown() {
  const bringer = useBringer();
  const who = useAppStore((s) => s.bringer);
  const route = useAppStore((s) => s.route);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  const ref = useRef<HTMLElement>(null);
  const shown = snapshot?.phase === 'pre-departure' && nowUtc !== null;
  useSheetHeight(ref, shown);
  if (!shown) return null;
  // Round up to whole seconds so the countdown ends at 00:00:01, then live tracking takes over.
  const remaining = Math.ceil((snapshot.departureUtc - nowUtc) / 1000) * 1000;
  return (
    <section
      ref={ref}
      className="info-panel"
      data-testid="countdown"
      aria-label="Countdown to departure"
    >
      <h2 className="info-headline">
        {bringer.name} is getting ready {bringer.atHome}
      </h2>
      <p className="countdown-label">He sets off in</p>
      <p className="countdown-time" data-testid="countdown-time">
        {formatCountdown(remaining)}
      </p>
      <p className="hint">Departure: {formatLocalTime(snapshot.departureUtc)} (your time)</p>
      {route && snapshot.refreshment.nextStartUtc !== null && (
        <p className="hint" data-testid="countdown-first-refreshment">
          First {bringer.drink} break:{' '}
          {nextRefreshmentLabel(route, snapshot.refreshment.nextIndex, who)} at{' '}
          {formatLocalTime(snapshot.refreshment.nextStartUtc)}
        </p>
      )}
      {snapshot.encounter.nextStartUtc !== null && (
        <p className="hint" data-testid="countdown-first-encounter">
          Something odd awaits on the way: first surprise at{' '}
          {formatLocalTime(snapshot.encounter.nextStartUtc)}
        </p>
      )}
      <WatchPreviewButton />
    </section>
  );
}
