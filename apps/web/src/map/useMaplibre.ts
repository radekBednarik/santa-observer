// Creates the single MapLibre map instance (plan.md Key Design Decision 1). maplibre-gl is loaded
// lazily so the panels render while the renderer downloads.
import { useEffect, useState, type RefObject } from 'react';
import type { Map as MaplibreMap } from 'maplibre-gl';
import type { AppConfig } from '../services/config.ts';
import { buildStyle } from './style.ts';

export interface MaplibreState {
  map: MaplibreMap | null;
  /** Set when the renderer could not start (e.g. GPU initialisation failed). */
  failed: boolean;
}

export function useMaplibre(
  container: RefObject<HTMLDivElement | null>,
  config: AppConfig,
): MaplibreState {
  const [state, setState] = useState<MaplibreState>({ map: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    let map: MaplibreMap | undefined;

    void import('maplibre-gl')
      .then(({ Map }) => {
        const element = container.current;
        if (cancelled || !element) return;
        map = new Map({
          container: element,
          style: buildStyle(config),
          center: [0, 25],
          zoom: 1.4,
          attributionControl: { compact: true },
          dragRotate: false,
        });
        setState({ map, failed: false });
      })
      .catch((error: unknown) => {
        console.error('Map could not be created:', error);
        if (!cancelled) setState({ map: null, failed: true });
      });

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [container, config]);

  return state;
}
