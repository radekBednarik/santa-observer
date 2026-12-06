import type { Basemap } from '@santa/core';
import { useAppStore } from '../app/store.ts';

const BASEMAPS: { basemap: Basemap; label: string }[] = [
  { basemap: 'night', label: 'Night map' },
  { basemap: 'satellite', label: 'Satellite' },
];

/** One-click switch between the night map and satellite imagery, for both views (specs/004). */
export function BasemapToggle() {
  const current = useAppStore((s) => s.basemap);
  return (
    <div className="view-toggle basemap-toggle" role="group" aria-label="Basemap">
      {BASEMAPS.map(({ basemap, label }) => (
        <button
          key={basemap}
          type="button"
          aria-pressed={current === basemap}
          data-testid={`basemap-${basemap}`}
          onClick={() => {
            useAppStore.getState().setBasemap(basemap);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
