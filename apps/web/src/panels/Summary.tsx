// After the journey (FR-018): Santa is home; every stop visited and the final gift total.
import { useRef } from 'react';
import { useAppStore } from '../app/store.ts';
import { useSheetHeight } from './useSheetHeight.ts';
import { formatGifts } from './format.ts';
import { WatchPreviewButton } from './PreviewControls.tsx';
import { useBringer } from '../bringer/useBringer.ts';
import { mugsLabel } from './refreshmentText.ts';
import { seasonYear } from '@santa/core';
import { EncountersFact } from '../encounters/EncountersDialog.tsx';

export function Summary() {
  const bringer = useBringer();
  const who = useAppStore((s) => s.bringer);
  const snapshot = useAppStore((s) => s.snapshot);
  const route = useAppStore((s) => s.route);
  const ref = useRef<HTMLElement>(null);
  const shown = snapshot?.phase === 'returned' && route !== null;
  useSheetHeight(ref, shown);
  if (!shown) return null;
  return (
    <section ref={ref} className="info-panel" data-testid="summary" aria-label="Journey summary">
      <h2 className="info-headline">
        {bringer.name} is back home {bringer.atHome}
      </h2>
      <dl className="info-facts">
        <div>
          <dt>Stops visited</dt>
          <dd data-testid="summary-stops">
            All {route.stops.length} of {route.stops.length}
          </dd>
        </div>
        <div>
          <dt>Gifts delivered</dt>
          <dd data-testid="summary-gifts">{formatGifts(snapshot.giftsDelivered)}</dd>
        </div>
        {snapshot.refreshment.mugs > 0 && (
          <div>
            <dt>{mugsLabel(bringer)}</dt>
            <dd data-testid="summary-mugs">{snapshot.refreshment.mugs}</dd>
          </div>
        )}
        {snapshot.encounter.count > 0 && (
          <EncountersFact
            route={route}
            year={seasonYear(snapshot.departureUtc)}
            state={snapshot.encounter}
            bringer={who}
            nowUtc={snapshot.returnUtc}
            testIdPrefix="summary"
          />
        )}
      </dl>
      <WatchPreviewButton />
    </section>
  );
}
