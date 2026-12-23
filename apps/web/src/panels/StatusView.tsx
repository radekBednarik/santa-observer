import { useAppStore } from '../app/store.ts';
import { Countdown } from './Countdown.tsx';
import { InfoPanel } from './InfoPanel.tsx';
import { MyLocation } from './MyLocation.tsx';
import { MusicButton } from './MusicButton.tsx';
import { SoundButton } from './SoundButton.tsx';
import { SnowButton } from '../festive/SnowButton.tsx';
import { Summary } from './Summary.tsx';
import { BringerToggle } from '../bringer/BringerToggle.tsx';
import { useBringer } from '../bringer/useBringer.ts';

/**
 * Non-blank fallback when no map can be rendered (constitution v1.1.0 Principle II, FR-015):
 * journey status in text. Later tasks add the info panel and My location here.
 */
export function StatusView() {
  const snapshot = useAppStore((s) => s.snapshot);
  const bringer = useBringer();

  return (
    <section className="status-view" aria-label={`${bringer.possessive} journey`}>
      <p className="notice" role="note">
        Your device can&apos;t display the map, so {bringer.possessive} journey is shown as text.
      </p>
      {!snapshot && <p>Checking where {bringer.name} is…</p>}
      <BringerToggle />
      <Countdown />
      <InfoPanel />
      <Summary />
      <MyLocation />
      <div className="status-switches">
        <MusicButton />
        <SoundButton />
        <SnowButton />
      </div>
    </section>
  );
}
