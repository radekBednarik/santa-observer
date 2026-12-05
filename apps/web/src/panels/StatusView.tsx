import { useAppStore } from '../app/store.ts';
import { Countdown } from './Countdown.tsx';
import { InfoPanel } from './InfoPanel.tsx';
import { Summary } from './Summary.tsx';

const PHASE_TEXT = {
  'pre-departure': 'Santa is getting ready at the North Pole.',
  'in-flight': 'Santa is flying between stops.',
  'at-stop': 'Santa is delivering gifts.',
  returned: 'Santa is back home at the North Pole.',
} as const;

/**
 * Non-blank fallback when no map can be rendered (constitution v1.1.0 Principle II, FR-015):
 * journey status in text. Later tasks add the info panel and My location here.
 */
export function StatusView() {
  const snapshot = useAppStore((s) => s.snapshot);
  const route = useAppStore((s) => s.route);

  return (
    <section className="status-view" aria-label="Santa's journey">
      <p className="notice" role="note">
        Your device can&apos;t display the map, so Santa&apos;s journey is shown as text.
      </p>
      {snapshot && route ? (
        <p data-testid="status-summary">
          {PHASE_TEXT[snapshot.phase]} Stops visited: {snapshot.stopsVisited} of{' '}
          {route.stops.length}. Gifts delivered: {snapshot.giftsDelivered.toLocaleString()}.
        </p>
      ) : (
        <p>Checking where Santa is…</p>
      )}
      <Countdown />
      <InfoPanel />
      <Summary />
    </section>
  );
}
