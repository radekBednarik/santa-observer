import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { Route } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { useTicker } from '../app/tickerContext.ts';
import type { AppConfig } from '../services/config.ts';
import {
  addJourneyLayers,
  bindStopClicks,
  geojsonSource,
  SANTA_SOURCE,
  STOPS_SOURCE,
  TRAVELLED_SOURCE,
} from './layers.ts';
import { MAP_NOTICE } from '../panels/Notices.tsx';
import { createFollowController } from './follow.ts';
import { bindMapErrorNotice } from './mapErrors.ts';
import { createMapUpdater } from './updateMap.ts';
import { useMaplibre } from './useMaplibre.ts';

export function MapView({ config, route }: { config: AppConfig; route: Route }) {
  const container = useRef<HTMLDivElement>(null);
  const { map, failed } = useMaplibre(container, config);
  const ticker = useTicker();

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
    if (!map || !ticker) return;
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
      const follow = createFollowController({
        map,
        projection,
        pointerTarget: map.getCanvasContainer(),
        releaseTarget: window,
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
    };

    // Attach once, as soon as the style is usable; addJourneyLayers is idempotent, so a
    // duplicate trigger is harmless and a failed attempt is retried on the next event. (The
    // style is set once; a later setStyle would need to re-attach.) 'styledata' and 'idle' cover a style that loaded before this effect
    // ran while sources were still loading (isStyleLoaded() false, 'load' already fired).
    let attaching = false;
    const run = () => {
      if (attaching || cancelled || !map.isStyleLoaded()) return;
      attaching = true;
      attach().catch((error: unknown) => {
        console.error('Journey layers could not be added:', error);
        attaching = false;
      });
    };
    map.on('load', run);
    map.on('styledata', run);
    map.on('idle', run);
    run();

    return () => {
      cancelled = true;
      map.off('load', run);
      map.off('styledata', run);
      map.off('idle', run);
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
