import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { applyView } from './projection.ts';
import { DEFAULT_PATH_STEP_KM, type Route } from '@santa/core';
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
import { createQualityMonitor, type Quality } from './quality.ts';
import { createMapUpdater, type MapUpdater } from './updateMap.ts';
import { useMaplibre } from './useMaplibre.ts';

/** Path point spacing in low quality: about a third of the points of the default 100 km. */
const LOW_QUALITY_STEP_KM = 300;
/** Pixel ratio cap in low quality (a 3x phone screen renders at half the pixels per axis). */
const LOW_QUALITY_MAX_PIXEL_RATIO = 1.5;

function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined;
}

export function MapView({ config, route }: { config: AppConfig; route: Route }) {
  const container = useRef<HTMLDivElement>(null);
  const { map, styleReady, failed, resourceFailed } = useMaplibre(container, config);
  const ticker = useTicker();
  const view = useAppStore((s) => s.view);
  const areaIndex = useAppStore((s) => s.areaStopIndex);
  const [layersReady, setLayersReady] = useState(false);
  const updaterRef = useRef<MapUpdater | null>(null);
  // Rendering quality (T074): low under prefers-reduced-motion or a sustained low frame rate.
  const [monitor] = useState(() =>
    createQualityMonitor({ reducedMotion: reducedMotionQuery()?.matches ?? false }),
  );
  const [quality, setQuality] = useState<Quality>(monitor.quality);

  useEffect(() => {
    const unsubscribe = monitor.subscribe(setQuality);
    const query = reducedMotionQuery();
    const onChange = (event: MediaQueryListEvent) => {
      monitor.setReducedMotion(event.matches);
    };
    query?.addEventListener('change', onChange);
    // The preference may have changed between the first render and this effect.
    if (query) monitor.setReducedMotion(query.matches);
    // Time spent hidden is not rendering time.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') monitor.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      query?.removeEventListener('change', onChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [monitor]);

  useEffect(() => {
    if (failed) useAppStore.getState().setWebgl2Supported(false);
  }, [failed]);

  // Tile/style/glyph failures: non-blocking notice; Santa, path and panel stay visible.
  useEffect(() => {
    if (resourceFailed) useAppStore.getState().pushNotice(MAP_NOTICE);
  }, [resourceFailed]);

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
        pathStepKm: () => (monitor.quality === 'low' ? LOW_QUALITY_STEP_KM : DEFAULT_PATH_STEP_KM),
        sink: {
          // setData resolves when the worker has applied the data; nothing waits for it.
          setSanta: (feature) => {
            const source = geojsonSource(map, SANTA_SOURCE);
            void source?.setData(feature);
            if (source) {
              const [lon = Number.NaN, lat = Number.NaN] = feature.geometry.coordinates;
              window.__SANTA_RENDERED__ = [lon, lat];
            }
          },
          setTravelled: (feature) => {
            void geojsonSource(map, TRAVELLED_SOURCE)?.setData(feature);
          },
          setVisited: (stopIndex, visited) => {
            map.setFeatureState({ source: STOPS_SOURCE, id: stopIndex }, { visited });
          },
          setNext: (stopIndex, next) => {
            map.setFeatureState({ source: STOPS_SOURCE, id: stopIndex }, { next });
            // Exposed for tests and debugging, like data-view and data-quality.
            if (container.current) {
              if (next) container.current.dataset.nextStop = String(stopIndex);
              else if (container.current.dataset.nextStop === String(stopIndex)) {
                delete container.current.dataset.nextStop;
              }
            }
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
        monitor.frame(performance.now());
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
        delete container.current?.dataset.nextStop;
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
  }, [map, styleReady, ticker, route, monitor]);

  // 2D/3D: switch the projection once the style is ready; re-draw the path for the new
  // projection (latitude clamping applies to mercator only).
  useEffect(() => {
    if (!map || !styleReady) return;
    const shown = applyView(
      map,
      view,
      (error) => {
        console.error('Globe projection unavailable:', error);
        useAppStore.getState().markGlobeUnsupported();
      },
      { atmosphere: quality === 'high' },
    );
    if (container.current) {
      container.current.dataset.view = shown;
      container.current.dataset.quality = quality;
    }
    updaterRef.current?.invalidate();
  }, [map, styleReady, view, quality]);

  // Low quality also renders fewer pixels on high-density screens, the lever that most helps
  // phone GPUs. High quality leaves MapLibre on the live devicePixelRatio (no override), so page
  // zoom and moving between screens keep working.
  useEffect(() => {
    if (!map || quality !== 'low') return;
    let query: MediaQueryList | undefined;
    const apply = () => {
      map.setPixelRatio(Math.min(window.devicePixelRatio, LOW_QUALITY_MAX_PIXEL_RATIO));
      // Follow later changes of the device pixel ratio (zoom, another screen).
      query?.removeEventListener('change', apply);
      query =
        typeof window.matchMedia === 'function'
          ? window.matchMedia(`(resolution: ${String(window.devicePixelRatio)}dppx)`)
          : undefined;
      query?.addEventListener('change', apply);
    };
    apply();
    return () => {
      query?.removeEventListener('change', apply);
      // MapLibre documents null as "no override".
      map.setPixelRatio(null as unknown as number);
    };
  }, [map, quality]);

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
