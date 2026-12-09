// Creates the single MapLibre map instance (plan.md Key Design Decision 1). maplibre-gl is loaded
// lazily so the panels render while the renderer downloads.
import { useEffect, useState, type RefObject } from 'react';
import type { Map as MaplibreMap } from 'maplibre-gl';
import type { AppConfig } from '../services/config.ts';
import { bindMapErrorNotice } from './mapErrors.ts';
import { buildStyle } from './style.ts';
// Only the emitted asset URL (a string); the worker itself loads when MapLibre starts.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

export interface MaplibreState {
  map: MaplibreMap | null;
  /**
   * True once the style is parsed ('style.load', registered right after construction), which is
   * all addSource/addLayer/setProjection need. Not 'load': that waits for every basemap tile,
   * so a hanging tile server would keep Santa off the map. Not map.isStyleLoaded(): it is false
   * whenever any source (e.g. Santa's GeoJSON, updated every frame) is loading.
   * False again from a WebGL context loss (the style is destroyed) until MapLibre has rebuilt the
   * style after the restore (specs/010).
   */
  styleReady: boolean;
  /**
   * Counts style loads (0 before the first). A rebuilt style after a context restore is a new
   * generation: what the app added to the old style (the 3D layer, feature state) must be added
   * again, even when React batches the lost/ready pair into one render (specs/010).
   */
  styleGeneration: number;
  /** Set when the renderer could not start (e.g. GPU initialisation failed). */
  failed: boolean;
  /**
   * Set when a map resource (style source, tiles, glyphs) failed to load. Listened for right after
   * construction: a fast failure (an aborted request, offline) can fire before any React effect.
   */
  resourceFailed: boolean;
  /** Set when a satellite imagery tile failed to load (specs/004 FR-012); told apart from the above. */
  imageryFailed: boolean;
}

export function useMaplibre(
  container: RefObject<HTMLDivElement | null>,
  config: AppConfig,
): MaplibreState {
  const [state, setState] = useState<MaplibreState>({
    map: null,
    styleReady: false,
    styleGeneration: 0,
    failed: false,
    resourceFailed: false,
    imageryFailed: false,
  });

  useEffect(() => {
    let cancelled = false;
    let map: MaplibreMap | undefined;

    // maplibre-gl resolves its worker relative to its own module URL, which breaks once bundled
    // (it would request /assets/maplibre-gl-worker.mjs, which is never emitted). Import the
    // self-contained worker as an emitted asset and point MapLibre at it explicitly.
    void import('maplibre-gl')
      .then(({ Map, setWorkerUrl }) => {
        const element = container.current;
        if (cancelled || !element) return;
        setWorkerUrl(workerUrl);
        const created = new Map({
          container: element,
          style: buildStyle(config),
          center: [0, 25],
          zoom: 1.4,
          // The city lights' credit (specs/015 FR-019) joins the sources MapLibre credits itself.
          attributionControl: { compact: true, customAttribution: config.nightLightsAttribution },
          // Starts flat and north-up like the 2D map (FR-010). On the globe, rotation and tilt
          // are switched on by cameraControls.ts (specs/005), which also owns these handlers.
          dragRotate: false,
          touchPitch: false,
        });
        created.touchZoomRotate.disableRotation();
        created.keyboard.disableRotation();
        map = created;
        bindMapErrorNotice(created, (kind) => {
          if (cancelled) return;
          setState((s) =>
            kind === 'imagery' ? { ...s, imageryFailed: true } : { ...s, resourceFailed: true },
          );
        });
        // Every style load, not just the first: MapLibre rebuilds the style after a WebGL context
        // restore (and after its workers restart) and fires style.load again (specs/010).
        created.on('style.load', () => {
          if (cancelled) return;
          setState((s) => ({
            ...s,
            map: created,
            styleReady: true,
            styleGeneration: s.styleGeneration + 1,
          }));
        });
        // The style (and every layer in it) is destroyed until the context is restored.
        created.on('webglcontextlost', () => {
          if (!cancelled) setState((s) => ({ ...s, styleReady: false }));
        });
        // resourceFailed and imageryFailed are not touched here; the cleanup resets it for each new map.
        setState((s) => ({
          ...s,
          map: created,
          styleReady: false,
          styleGeneration: 0,
          failed: false,
        }));
      })
      .catch((error: unknown) => {
        console.error('Map could not be created:', error);
        if (!cancelled) {
          setState((s) => ({
            ...s,
            map: null,
            styleReady: false,
            styleGeneration: 0,
            failed: true,
          }));
        }
      });

    return () => {
      cancelled = true;
      map?.remove();
      // A new map (config change) starts clean: no removed map, style or old failure.
      setState({
        map: null,
        styleReady: false,
        styleGeneration: 0,
        failed: false,
        resourceFailed: false,
        imageryFailed: false,
      });
    };
  }, [container, config]);

  return state;
}
