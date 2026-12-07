import { useAppStore } from '../app/store.ts';
import { Countdown } from './Countdown.tsx';
import { InfoPanel } from './InfoPanel.tsx';
import { MyLocation } from './MyLocation.tsx';
import { SoundButton } from './SoundButton.tsx';
import { SnowButton } from '../festive/SnowButton.tsx';
import { Summary } from './Summary.tsx';

/**
 * Non-blank fallback when no map can be rendered (constitution v1.1.0 Principle II, FR-015):
 * journey status in text. Later tasks add the info panel and My location here.
 */
export function StatusView() {
  const snapshot = useAppStore((s) => s.snapshot);

  return (
    <section className="status-view" aria-label="Santa's journey">
      <p className="notice" role="note">
        Your device can&apos;t display the map, so Santa&apos;s journey is shown as text.
      </p>
      {!snapshot && <p>Checking where Santa is…</p>}
      <Countdown />
      <InfoPanel />
      <Summary />
      <MyLocation />
      <div className="status-switches">
        <SoundButton />
        <SnowButton />
      </div>
    </section>
  );
}
