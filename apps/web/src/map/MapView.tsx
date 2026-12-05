import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { Route } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { useTicker } from '../app/tickerContext.ts';
import type { AppConfig } from '../services/config.ts';
import {
  addJourneyLayers,
  geojsonSource,
  SANTA_SOURCE,
  STOPS_SOURCE,
  TRAVELLED_SOURCE,
} from './layers.ts';
import { createMapUpdater } from './updateMap.ts';
import { useMaplibre } from './useMaplibre.ts';

export function MapView({ config, route }: { config: AppConfig; route: Route }) {
  const container = useRef<HTMLDivElement>(null);
  const { map, failed } = useMaplibre(container, config);
  const ticker = useTicker();

  useEffect(() => {
    if (failed) useAppStore.getState().setWebgl2Supported(false);
  }, [failed]);

  // Journey layers + per-frame updates once the style is ready and the ticker exists.
  useEffect(() => {
    if (!map || !ticker) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const attach = async () => {
      await addJourneyLayers(map, route);
      if (cancelled) return;
      const updater = createMapUpdater({
        route,
        // getProjection() is undefined until a projection is set explicitly (default: mercator),
        // despite its declared type.
        projection: () =>
          (map.getProjection() as { type?: string } | undefined)?.type === 'globe'
            ? 'globe'
            : 'mercator',
        sink: {
          // setData resolves when the worker has applied the data; nothing waits for it.
          setSanta: (feature) => {
            void geojsonSource(map, SANTA_SOURCE)?.setData(feature);
          },
          setTravelled: (feature) => {
            void geojsonSource(map, TRAVELLED_SOURCE)?.setData(feature);
          },
          setVisited: (stopIndex, visited) => {
            map.setFeatureState({ source: STOPS_SOURCE, id: stopIndex }, { visited });
          },
        },
      });
      unsubscribe = ticker.subscribe((state, nowUtc) => {
        updater.update(state, nowUtc);
      });
      ticker.refresh();
    };

    const run = () => {
      attach().catch((error: unknown) => {
        console.error('Journey layers could not be added:', error);
      });
    };
    if (map.isStyleLoaded()) run();
    else map.once('load', run);

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [map, ticker, route]);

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
