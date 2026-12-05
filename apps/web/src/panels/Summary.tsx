// After the journey (FR-018): Santa is home; every stop visited and the final gift total.
import { useAppStore } from '../app/store.ts';
import { formatGifts } from './format.ts';

export function Summary() {
  const snapshot = useAppStore((s) => s.snapshot);
  const route = useAppStore((s) => s.route);
  if (snapshot?.phase !== 'returned' || !route) return null;
  return (
    <section className="info-panel" data-testid="summary" aria-label="Journey summary">
      <h2 className="info-headline">Santa is back home at the North Pole</h2>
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
      </dl>
    </section>
  );
}
