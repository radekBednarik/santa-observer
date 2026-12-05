import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { applyView } from './projection.ts';
import type { Route } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { useTicker } from '../app/tickerContext.ts';
import type { AppConfig } from '../services/config.ts';
import {
  addJourneyLayers,
  AREA_SOURCE,
  bindStopClicks,
  geojsonSource,
  SANTA_SOURCE,
  STOPS_SOURCE,
  TRAVELLED_SOURCE,
} from './layers.ts';
import { MAP_NOTICE } from '../panels/Notices.tsx';
import { createFollowController } from './follow.ts';
import { bindMapErrorNotice } from './mapErrors.ts';
import { createMapUpdater, type MapUpdater } from './updateMap.ts';
import { useMaplibre } from './useMaplibre.ts';

export function MapView({ config, route }: { config: AppConfig; route: Route }) {
  const container = useRef<HTMLDivElement>(null);
  const { map, styleReady, failed } = useMaplibre(container, config);
  const ticker = useTicker();
  const view = useAppStore((s) => s.view);
  const areaIndex = useAppStore((s) => s.areaStopIndex);
  const [layersReady, setLayersReady] = useState(false);
  const updaterRef = useRef<MapUpdater | null>(null);

  useEffect(() => {
    if (failed) useAppStore.getState().setWebgl2Supported(false);
  }, [failed]);

  // Tile/style/glyph failures: non-blocking notice; Santa, path and panel stay visible.
  useEffect(() => {
    if (!map) return;
    return bindMapErrorNotice(map, () => {
      useAppStore.getState().pushNotice(MAP_NOTICE);
    });
  }, [map]);

  // Journey layers + per-frame updates once the style is ready and the ticker exists.
  useEffect(() => {
    if (!map || !styleReady || !ticker) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    // getProjection() is undefined until a projection is set explicitly (default: mercator),
    // despite its declared type.
    const projection = () =>
      (map.getProjection() as { type?: string } | undefined)?.type === 'globe'
        ? 'globe'
        : 'mercator';

    const attach = async () => {
      await addJourneyLayers(map, route);
      if (cancelled) return;
      const updater = createMapUpdater({
        route,
        projection,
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
      updaterRef.current = updater;
      const follow = createFollowController({
        map,
        projection,
        interactionTarget: map.getCanvasContainer(),
        isFollowing: () => useAppStore.getState().follow,
        stopFollowing: () => {
          useAppStore.getState().setFollow(false);
        },
      });
      const unsubscribeFrames = ticker.subscribe((state, nowUtc) => {
        updater.update(state, nowUtc);
        follow.update(state);
      });
      const unbindStops = bindStopClicks(map, (index) => {
        useAppStore.getState().selectStop(index);
      });
      unsubscribe = () => {
        unsubscribeFrames();
        follow.dispose();
        unbindStops();
        delete container.current?.dataset.journeyReady;
      };
      ticker.refresh();
      // Signal (for tests and debugging) that layers, updater and follow are attached.
      if (container.current) container.current.dataset.journeyReady = 'true';
      setLayersReady(true);
    };

    attach().catch((error: unknown) => {
      console.error('Journey layers could not be added:', error);
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [map, styleReady, ticker, route]);

  // 2D/3D: switch the projection once the style is ready; re-draw the path for the new
  // projection (latitude clamping applies to mercator only).
  useEffect(() => {
    if (!map || !styleReady) return;
    const shown = applyView(map, view, (error) => {
      console.error('Globe projection unavailable:', error);
      useAppStore.getState().markGlobeUnsupported();
    });
    if (container.current) container.current.dataset.view = shown;
    updaterRef.current?.invalidate();
  }, [map, styleReady, view]);

  // Highlight the visitor's chosen stop (My location).
  useEffect(() => {
    if (!map || !layersReady) return;
    const stop = areaIndex === null ? undefined : route.stops[areaIndex];
    void geojsonSource(map, AREA_SOURCE)?.setData({
      type: 'FeatureCollection',
      features: stop
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
            },
          ]
        : [],
    });
  }, [map, layersReady, areaIndex, route]);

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
