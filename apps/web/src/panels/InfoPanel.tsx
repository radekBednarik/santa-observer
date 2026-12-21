// Live journey summary (FR-013), rendered from the store's once-per-second snapshot.
import { useRef } from 'react';
import { useSheetHeight } from './useSheetHeight.ts';
import { useAppStore } from '../app/store.ts';
import { formatAltitude, formatCountdown, formatGifts, formatSpeed } from './format.ts';
import { useBringer } from '../bringer/useBringer.ts';
import { mugsLabel, nextRefreshmentLabel, refreshingHeadline } from './refreshmentText.ts';
import { useFlyover } from '../geo/useFlyover.ts';
import { seasonYear } from '@santa/core';
import { encounterCaption } from '../encounters/encounterText.ts';
import { EncountersFact } from '../encounters/EncountersDialog.tsx';

export function InfoPanel() {
  const bringer = useBringer();
  const who = useAppStore((s) => s.bringer);
  const ref = useRef<HTMLElement>(null);
  const snapshot = useAppStore((s) => s.snapshot);
  const nowUtc = useAppStore((s) => s.snapshotNowUtc);
  const route = useAppStore((s) => s.route);
  const flyingOver = useFlyover();
  const placesReady = useAppStore((s) => typeof s.places === 'object');
  const live = snapshot?.phase === 'in-flight' || snapshot?.phase === 'at-stop';
  useSheetHeight(ref, live && route !== null && nowUtc !== null);
  // Live journey only; Countdown and Summary cover before departure and after return.
  if (!snapshot || !route || nowUtc === null) return null;
  if (snapshot.phase === 'pre-departure' || snapshot.phase === 'returned') return null;

  const next = snapshot.nextStopIndex === null ? null : route.stops[snapshot.nextStopIndex];
  const last = snapshot.lastStopIndex < 0 ? null : route.stops[snapshot.lastStopIndex];
  const refreshing = refreshingHeadline(route, snapshot.refreshment, who, bringer);
  const nextRefreshment = nextRefreshmentLabel(route, snapshot.refreshment.nextIndex, who);
  // A funny encounter (specs/024 FR-009): its caption is the headline while it happens.
  const met = snapshot.encounter.current;
  const metData = met ? route.encounters?.[met.index] : undefined;
  const encounterHeadline = metData ? encounterCaption(metData.kind, metData.caption, who) : null;
  const headline =
    encounterHeadline ??
    refreshing ??
    (snapshot.phase === 'at-stop'
      ? `Delivering gifts in ${last?.name ?? 'a town'}`
      : next
        ? `In flight to ${next.name}`
        : `Flying home to ${bringer.home}`);

  return (
    <section ref={ref} className="info-panel" data-testid="info-panel" aria-label="Journey summary">
      <h2
        className="info-headline"
        {...(encounterHeadline
          ? { 'data-testid': 'info-encounter' }
          : refreshing
            ? { 'data-testid': 'info-refreshment' }
            : {})}
      >
        {headline}
      </h2>
      <dl className="info-facts">
        <div>
          <dt>Next stop</dt>
          <dd data-testid="info-next-stop">
            {next ? `${next.name}, ${next.country}` : bringer.homeName}
          </dd>
        </div>
        {/* On the ground the row keeps its place, unseen, so the panel does not jump at every
            landing and take-off (specs/020 FR-001). */}
        {placesReady &&
          (flyingOver !== null ? (
            <div>
              <dt>Flying over</dt>
              <dd data-testid="info-flyover">{flyingOver}</dd>
            </div>
          ) : (
            <div className="info-fact-placeholder" aria-hidden="true">
              <dt>Flying over</dt>
              <dd>&nbsp;</dd>
            </div>
          ))}
        <div>
          <dt>Arrives in</dt>
          <dd data-testid="info-countdown">
            {formatCountdown((snapshot.nextArrivalUtc ?? nowUtc) - nowUtc)}
          </dd>
        </div>
        <div>
          <dt>Speed</dt>
          <dd data-testid="info-speed">{formatSpeed(snapshot.flight.speedKmh)}</dd>
        </div>
        <div>
          <dt>Altitude</dt>
          <dd data-testid="info-altitude">{formatAltitude(snapshot.flight.altitudeM)}</dd>
        </div>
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
        {nextRefreshment && snapshot.refreshment.nextStartUtc !== null && (
          <div>
            <dt>Next refreshment</dt>
            <dd data-testid="info-next-refreshment">
              {nextRefreshment} in{' '}
              <span data-testid="info-next-refreshment-countdown">
                {formatCountdown(snapshot.refreshment.nextStartUtc - nowUtc)}
              </span>
            </dd>
          </div>
        )}
        {/* Mugs and encounters share a cell in the three-column layouts (specs/024 R7). */}
        <div className="info-fact-pair">
          {(route.refreshments?.length ?? 0) > 0 && (
            <div>
              <dt>{mugsLabel(bringer)}</dt>
              <dd data-testid="info-mugs">{snapshot.refreshment.mugs}</dd>
            </div>
          )}
          {(route.encounters?.length ?? 0) > 0 && (
            <EncountersFact
              route={route}
              year={seasonYear(nowUtc)}
              state={snapshot.encounter}
              bringer={who}
              nowUtc={nowUtc}
            />
          )}
        </div>
      </dl>
    </section>
  );
}
