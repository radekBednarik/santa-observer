// Live journey summary (FR-013), rendered from the 1 Hz store snapshot.
import { useEffect, useRef } from 'react';
import { useAppStore } from '../app/store.ts';
import { formatCountdown, formatGifts } from './format.ts';

/** Publish the panel's height as --sheet-height so controls can sit above the mobile sheet. */
function useSheetHeight(ref: React.RefObject<HTMLElement | null>, rendered: boolean) {
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        root.style.setProperty(
          '--sheet-height',
          `${String(entry.target.getBoundingClientRect().height)}px`,
        );
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--sheet-height');
    };
    // Re-subscribe only when the panel appears or disappears, not on every 1 Hz update.
  }, [ref, rendered]);
}

export function InfoPanel() {
  const ref = useRef<HTMLElement>(null);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  const route = useAppStore((s) => s.route);
  useSheetHeight(ref, snapshot !== null && route !== null && nowUtc !== null);
  if (!snapshot || !route || nowUtc === null) return null;

  const next = snapshot.nextStopIndex === null ? null : route.stops[snapshot.nextStopIndex];
  const last = snapshot.lastStopIndex < 0 ? null : route.stops[snapshot.lastStopIndex];
  const headingHome = snapshot.nextStopIndex === null && snapshot.phase !== 'returned';

  let headline: string;
  switch (snapshot.phase) {
    case 'pre-departure':
      headline = 'Santa is getting ready at the North Pole';
      break;
    case 'returned':
      headline = 'Santa is back home at the North Pole';
      break;
    case 'at-stop':
      headline = `Delivering gifts in ${last?.name ?? 'a town'}`;
      break;
    case 'in-flight':
      headline = headingHome
        ? 'Flying home to the North Pole'
        : `In flight to ${next?.name ?? '…'}`;
      break;
  }

  return (
    <section ref={ref} className="info-panel" data-testid="info-panel" aria-label="Journey summary">
      <h2 className="info-headline">{headline}</h2>
      <dl className="info-facts">
        {snapshot.phase !== 'returned' && (
          <>
            <div>
              <dt>Next stop</dt>
              <dd data-testid="info-next-stop">
                {next ? `${next.name}, ${next.country}` : 'North Pole'}
              </dd>
            </div>
            <div>
              <dt>{snapshot.phase === 'pre-departure' ? 'Departs in' : 'Arrives in'}</dt>
              <dd data-testid="info-countdown">
                {formatCountdown(
                  (snapshot.phase === 'pre-departure'
                    ? snapshot.departureUtc
                    : (snapshot.nextArrivalUtc ?? nowUtc)) - nowUtc,
                )}
              </dd>
            </div>
          </>
        )}
        <div>
          <dt>Stops visited</dt>
          <dd data-testid="info-stops">
            {snapshot.stopsVisited} / {route.stops.length}
          </dd>
        </div>
        <div>
          <dt>Gifts delivered</dt>
          <dd data-testid="info-gifts">{formatGifts(snapshot.giftsDelivered)}</dd>
        </div>
      </dl>
    </section>
  );
}
