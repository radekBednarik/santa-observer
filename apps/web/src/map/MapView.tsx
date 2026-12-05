import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { useAppStore } from '../app/store.ts';
import type { AppConfig } from '../services/config.ts';
import { useMaplibre } from './useMaplibre.ts';

export function MapView({ config }: { config: AppConfig }) {
  const container = useRef<HTMLDivElement>(null);
  const { failed } = useMaplibre(container, config);

  useEffect(() => {
    if (failed) useAppStore.getState().setWebgl2Supported(false);
  }, [failed]);

  return (
    <div
      ref={container}
      className="map"
      data-testid="map"
      role="region"
      aria-label="Map of Santa's journey"
    />
  );
}
