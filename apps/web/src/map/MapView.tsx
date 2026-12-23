import { cameraProbe } from '../audio/cameraProbe.ts';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { LngLat, Map as MaplibreMap } from 'maplibre-gl';
import { applyBasemap, imageryFadeMs } from './basemap.ts';
import { applyView } from './projection.ts';
import {
  bringerRoute,
  daylightAt,
  DEFAULT_PATH_STEP_KM,
  standPoints,
  type JourneyState,
  type LngLat as LngLatPair,
  type SunPosition,
  type Route,
  type View,
} from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { useTicker } from '../app/tickerContext.ts';
import { DEFAULT_MAX_FPS } from '../app/ticker.ts';
import type { AppConfig } from '../services/config.ts';
import {
  addJourneyLayers,
  AREA_SOURCE,
  applyBringerStyle,
  bindStopClicks,
  geojsonSource,
  giftDaylightStates,
  glowColour,
  GIFT_POPS_SOURCE,
  setFlatGiftsVisible,
  HOME_LAYER,
  HOME_SOURCE,
  homeFeature,
  setHomeIconVisible,
  STOPS_SOURCE,
  TRAVELLED_GLOW_HEAD_LAYER,
  TRAVELLED_GLOW_HEAD_SOURCE,
  TRAVELLED_GLOW_LAYER,
  TRAVELLED_GLOW_SOURCE,
  TRAVELLED_HEAD_SOURCE,
  TRAVELLED_SOURCE,
  trailImage,
  loadImage,
} from './layers.ts';
import {
  createDayNightController,
  type DayNightController,
} from './daynight/dayNightController.ts';
import { glowGradient } from './daynight/glow.ts';
import { lightPositionForSun } from './daynight/atmosphere.ts';
import { MAP_NOTICE } from '../panels/Notices.tsx';
import { IMAGERY_NOTICE } from '../app/notices.ts';
import { applyCameraControls, cameraControlPlan } from './cameraControls.ts';
import { CompassButton } from './CompassButton.tsx';
import { createFollowController, type FollowController, type HomeView } from './follow.ts';
import { createOrbitHandler, type OrbitHandler } from './orbit.ts';
import { createQualityMonitor, type Quality } from './quality.ts';
import { SKY_LAYER, createSkyLayer } from './sky/skyLayer.ts';
import { skyPlan } from './sky/skyPlan.ts';
import { createMapUpdater, type MapUpdater } from './updateMap.ts';
import { createSantaMarker, type SantaMarker } from './santaMarker.ts';
import {
  addRefreshmentLayers,
  overlayCollection,
  REFRESHMENT_OVERLAY_SOURCE,
  REFRESHMENT_STANDS_LAYER,
  REFRESHMENT_STANDS_SOURCE,
  setRefreshmentOverlayVisible,
  setStandIconsShown,
  standsCollection,
  standsFor3D,
  standsKey,
} from './refreshmentLayers.ts';
import {
  addEncounterLayers,
  ENCOUNTER_OVERLAY_SOURCE,
  encounterOverlay,
  setEncounterOverlayVisible,
} from './encounterLayers.ts';
import { createTurnPresenter } from './turnPresenter.ts';
import { flatGiftsVisible } from './giftMarkers.ts';
import { cachedLightsFrame, createLightsAnimator, LIGHTS_IMAGE } from './lights.ts';
import { cachedStardustFrame } from './stardust.ts';
import {
  nextPresentation,
  santaIconVisible,
  type Presentation,
  type PresentationEvent,
} from './model/presentation.ts';
import type { SleighFrameInfo, SleighLayer } from './model/sleighLayer.ts';
import { homeFrame, type HomeFrame } from './home/homeFrame.ts';
import { poleConstrain } from './poleConstrain.ts';
import { SATELLITE_LAYER } from './style.ts';
import { useMaplibre } from './useMaplibre.ts';
import { whenStill } from './whenStill.ts';
import { BRINGER_TEXT } from '../bringer/bringer.ts';
import {
  createLandmarkHighlight,
  HIGHLIGHT_LAYER,
  type LandmarkHighlight,
  PULSE_LAYER,
  RING_LAYER,
  RING_PX,
} from '../landmarks/landmarkHighlight.ts';
import { isPhoneLayout } from '../landmarks/phoneLayout.ts';
import { readLandmarksInView, useLandmarkTour } from '../landmarks/useLandmarkTour.ts';
import { addPlaceLayers, applyPlacePaint, LANDMARK_LAYER, PLACE_LAYERS } from './placeLayers.ts';

/** Path point spacing in low quality: about a third of the points of the default 100 km. */
const LOW_QUALITY_STEP_KM = 300;
/** Journey updates per second in low quality (specs/019 FR-002). */
const LOW_QUALITY_MAX_FPS = 30;
/** Pixel ratio cap in low quality (a 3x phone screen renders at half the pixels per axis). */
const LOW_QUALITY_MAX_PIXEL_RATIO = 1.5;

function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined;
}

interface ModelState {
  presentation: Presentation;
  layer: SleighLayer | null;
}

/**
 * The 3D sleigh team's lifecycle on one map (research R7). Imperative, like the other map wiring:
 * `sync` shows exactly one Santa (FR-006) and mirrors the state on the container for tests;
 * `start` loads three.js and the model the first time the globe is shown (FR-011), so 2D
 * visitors never download them, and only after the journey layers, so the model draws on top.
 */
function sleighModel(ctx: {
  map: MaplibreMap;
  container: RefObject<HTMLDivElement | null>;
  model: RefObject<ModelState>;
  shownView: RefObject<View | null>;
  lastState: RefObject<JourneyState | null>;
  /** The instant of `lastState` (UTC ms): falling gifts are timed by it (specs/007). */
  lastNow: RefObject<number | null>;
  /** Where the team stands on its home island, for the follow camera (specs/014). */
  homeTarget: RefObject<HomeView | null>;
  /** The follow camera: its close-up enlarges the team (specs/025). */
  follow: RefObject<FollowController | null>;
  quality: () => Quality;
  /** Gifts on visited cities (specs/011 US1): stops and the updater's running pops. */
  route: Route;
  updater: RefObject<MapUpdater | null>;
  /** The flat marker (specs/019 US3), once the journey layers are attached. */
  santaMarker: RefObject<SantaMarker | null>;
}) {
  const { map, container, model, homeTarget } = ctx;
  const sync = () => {
    if (container.current) container.current.dataset.santaModel = model.current.presentation;
    const view = ctx.shownView.current;
    if (!view) return;
    const iconVisible = santaIconVisible(model.current.presentation, view);
    ctx.santaMarker.current?.setVisible(iconVisible);
    try {
      // The flat home goes with the flat sleigh: the 3D home replaces it (specs/014).
      setHomeIconVisible(map, iconVisible);
      // The flat helper and drinking badge go with the flat sleigh (specs/016 R7).
      setRefreshmentOverlayVisible(map, iconVisible);
      // And so does the flat encounter visitor (specs/024 R4).
      setEncounterOverlayVisible(map, iconVisible);
    } catch (error) {
      // The map was removed (config change) while the model was loading: nothing to update.
      console.error('Santa picture could not be updated:', error);
      return;
    }
    if (container.current) {
      container.current.dataset.santaIcon = iconVisible ? 'visible' : 'hidden';
      container.current.dataset.homeIcon = iconVisible ? 'visible' : 'hidden';
    }
    // The flat gifts follow the same rule: the 3D gifts replace them once drawn (specs/011).
    const giftsVisible = flatGiftsVisible(model.current.presentation, view);
    setFlatGiftsVisible(map, giftsVisible);
    // The flat stand mugs too: the 3D huts replace them on the globe (specs/016).
    setStandIconsShown(map, giftsVisible);
    if (container.current) {
      container.current.dataset.flatGifts = giftsVisible ? 'visible' : 'hidden';
      container.current.dataset.standIcons = giftsVisible ? 'visible' : 'hidden';
    }
  };
  const dispatch = (event: PresentationEvent) => {
    model.current.presentation = nextPresentation(model.current.presentation, event);
    sync();
  };
  const onFrame = ({
    shown,
    animated,
    placement,
    gifts,
    visitedGifts,
    home,
    lighting,
    refreshment,
    encounter,
  }: SleighFrameInfo) => {
    const element = container.current;
    if (!element) return;
    // Called every frame: touch the DOM only when something changes.
    if (shown !== (element.dataset.santaModelShown === 'true')) {
      if (shown) element.dataset.santaModelShown = 'true';
      else delete element.dataset.santaModelShown;
    }
    if (element.dataset.modelAnimated !== String(animated)) {
      element.dataset.modelAnimated = String(animated);
    }
    if (placement) window.__SANTA_MODEL__ = placement;
    window.__SANTA_GIFTS__ = gifts ?? { active: 0, released: 0 };
    window.__SANTA_GIFTS_3D__ = { shown: visitedGifts };
    if (lighting) window.__SANTA_LIGHTING__ = lighting;
    // Refreshments drawn on the globe (specs/016 contracts/refreshments.md).
    if (refreshment) window.__SANTA_REFRESHMENT__ = refreshment;
    // The funny encounter drawn on the globe (specs/024 contracts/encounters.md).
    if (encounter) window.__SANTA_ENCOUNTER__ = encounter;
    // The home (specs/014 contracts/home-ui.md).
    if (home) window.__SANTA_HOME__ = home;
    homeTarget.current = home?.view ?? null;
    const drawn = home?.shown ? 'drawn' : 'hidden';
    if (element.dataset.home !== drawn) element.dataset.home = drawn;
    if (home && element.dataset.homePhase !== home.kind) element.dataset.homePhase = home.kind;
  };
  // The chosen gift-bringer's home frame, worked out once per bringer and season (specs/014).
  let homeCache: { route: Route; departureUtc: number; frame: HomeFrame } | null = null;
  const getHome = (): HomeFrame | null => {
    const state = ctx.lastState.current;
    if (!state) return null;
    // Ježíšek's route is derived from Santa's: start from the loaded one (specs/012).
    const { baseRoute, bringer } = useAppStore.getState();
    const route = bringerRoute(baseRoute ?? ctx.route, bringer);
    if (homeCache?.route !== route || homeCache.departureUtc !== state.departureUtc) {
      homeCache = {
        route,
        departureUtc: state.departureUtc,
        frame: homeFrame(route, state.departureUtc),
      };
    }
    return homeCache.frame;
  };
  const start = () => {
    if (model.current.presentation !== 'idle' || ctx.shownView.current !== '3d') return;
    if (!map.getLayer(HOME_LAYER)) return; // journey layers first; started again once added
    const current = model.current;
    dispatch('show3d');
    const fail = (error: unknown) => {
      if (model.current !== current) return; // a newer map replaced this one
      console.error('3D sleigh model unavailable:', error);
      dispatch('failed');
    };
    import('./model/sleighLayer.ts')
      .then(({ createSleighLayer }) => {
        if (model.current !== current) return;
        const layer = createSleighLayer({
          isEnabled: () => ctx.shownView.current === '3d',
          getState: () => ctx.lastState.current,
          getNowUtc: () => ctx.lastNow.current,
          isReducedMotion: () => reducedMotionQuery()?.matches ?? false,
          getQuality: ctx.quality,
          onLoaded: () => {
            if (model.current === current) dispatch('loaded');
          },
          onFailed: fail,
          onFrame,
          stops: ctx.route.stops.map((stop) => ({ lng: stop.lon, lat: stop.lat })),
          getVisitedCount: () => ctx.lastState.current?.stopsVisited ?? 0,
          getPops: () => ctx.updater.current?.pops() ?? [],
          onParts: (names) => {
            window.__SANTA_MODEL_PARTS__ = names;
          },
          getBringer: () => useAppStore.getState().bringer,
          getHome,
          onHomeParts: (names) => {
            window.__SANTA_HOME_PARTS__ = names;
          },
          getCloseUp: () => ctx.follow.current?.closeUp() ?? null,
          getStands: () => {
            const shownRoute = useAppStore.getState().route;
            const now = ctx.lastNow.current;
            return shownRoute && now !== null ? standsFor3D(shownRoute, now) : [];
          },
        });
        current.layer = layer;
        map.addLayer(layer);
      })
      .catch(fail);
  };
  return { sync, start };
}

/** Height of the phone's buttons over the map, above the free part between them and the sheet. */
const PHONE_CONTROLS_PX = 110;

/** On phones, how far up a close-up moves to be in the middle of the free part of the map. */
function closeUpRaisePx(mapHeight: number): number {
  if (!isPhoneLayout()) return 0;
  const style = document.documentElement.style;
  const sheet = Number.parseFloat(style.getPropertyValue('--sheet-height')) || 0;
  return Math.min(mapHeight * 0.2, Math.max(0, (sheet - PHONE_CONTROLS_PX) / 2));
}

/** A hand turn ends "Behind Santa"; following stays on (specs/005 FR-011). */
const endChase = () => {
  useAppStore.getState().setChase(false);
};

export function MapView({ config, route }: { config: AppConfig; route: Route }) {
  const container = useRef<HTMLDivElement>(null);
  const bringer = useAppStore((s) => s.bringer);
  const { map, styleReady, styleGeneration, failed, resourceFailed, imageryFailed } = useMaplibre(
    container,
    config,
  );
  const ticker = useTicker();
  const view = useAppStore((s) => s.view);
  const areaIndex = useAppStore((s) => s.areaStopIndex);
  const basemap = useAppStore((s) => s.basemap);
  const follow = useAppStore((s) => s.follow);
  const [layersReady, setLayersReady] = useState(false);
  const updaterRef = useRef<MapUpdater | null>(null);
  // Rendering quality (T074): low under prefers-reduced-motion or a sustained low frame rate.
  const [monitor] = useState(() =>
    createQualityMonitor({
      reducedMotion: reducedMotionQuery()?.matches ?? false,
      minFps: window.__SANTA_MIN_FPS__,
    }),
  );
  const [quality, setQuality] = useState<Quality>(monitor.quality);
  // The view actually shown (the globe can fail and fall back to 2D).
  const shownViewRef = useRef<View | null>(null);
  // The view last applied, so only a view switch (not a quality change) flattens the camera.
  const appliedViewRef = useRef<View | null>(null);
  // The 3D sleigh team (specs/003): flat picture until it is ready, and for good if it fails.
  const modelRef = useRef<ModelState>({ presentation: 'idle', layer: null });
  // Santa's flat marker (specs/019 US3): a DOM element, per attached style.
  const santaMarkerRef = useRef<SantaMarker | null>(null);
  // Orbit around Santa while following on the globe (specs/005 FR-003, FR-005).
  const orbitRef = useRef<OrbitHandler | null>(null);
  const followRef = useRef<FollowController | null>(null);
  // The shown view as state, for the controls rendered with the map (the compass).
  const [shownView, setShownView] = useState<View | null>(null);
  const lastStateRef = useRef<JourneyState | null>(null);
  const lastNowRef = useRef<number | null>(null);
  const homeTarget = useRef<HomeView | null>(null);
  // Day and night (specs/015): the shading layers and the daylight tick, per attached style.
  const dayNightRef = useRef<DayNightController | null>(null);
  // The night sky around the globe (specs/023): one layer per map, so the star catalogue is loaded
  // once and survives style rebuilds and context restores.
  const [sky] = useState(() => createSkyLayer());
  const highlightRef = useRef<LandmarkHighlight | null>(null);

  useEffect(() => {
    const unsubscribe = monitor.subscribe(setQuality);
    const query = reducedMotionQuery();
    const onChange = (event: MediaQueryListEvent) => {
      monitor.setReducedMotion(event.matches);
    };
    query?.addEventListener('change', onChange);
    // The preference may have changed between the first render and this effect.
    if (query) monitor.setReducedMotion(query.matches);
    // Time spent hidden is not rendering time; a return is judged afresh (specs/009).
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') monitor.pause();
      else monitor.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      query?.removeEventListener('change', onChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [monitor]);

  // The journey's update cap follows the rendering quality (specs/019 FR-001, FR-002): 30 per
  // second in low quality, 60 otherwise; back to 60 when the map goes away.
  useEffect(() => {
    if (!ticker) return;
    ticker.setMaxFps(quality === 'low' ? LOW_QUALITY_MAX_FPS : DEFAULT_MAX_FPS);
    return () => {
      ticker.setMaxFps(DEFAULT_MAX_FPS);
    };
  }, [ticker, quality]);

  // Snowfall follows the map's rendering quality (specs/011 R6); without a map it is high.
  useEffect(() => {
    useAppStore.getState().setRenderQuality(quality);
  }, [quality]);
  useEffect(
    () => () => {
      useAppStore.getState().setRenderQuality('high');
    },
    [],
  );

  useEffect(() => {
    if (failed) useAppStore.getState().setWebgl2Supported(false);
  }, [failed]);

  // Tile/style/glyph failures: non-blocking notice; Santa, path and panel stay visible.
  useEffect(() => {
    if (resourceFailed) useAppStore.getState().pushNotice(MAP_NOTICE);
  }, [resourceFailed]);

  // Satellite tiles failed (specs/004 FR-012): once per visit; the dark land shows through.
  const imageryNoticeShown = useRef(false);
  useEffect(() => {
    if (!imageryFailed || imageryNoticeShown.current) return;
    imageryNoticeShown.current = true;
    useAppStore.getState().pushNotice(IMAGERY_NOTICE);
  }, [imageryFailed]);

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

    let shownHomeKey = '';
    // The sun of the last daylight tick (specs/015 R10): per-feature dimming uses it.
    let tickSun: SunPosition | null = null;
    // The halo's last light azimuth: the next one turns the short way from it (specs/015 R9).
    let lightAzimuthal: number | null = null;
    // What the last daylight tick applied, for tests (contracts/daynight.md).
    const dayNightDebug: NonNullable<Window['__SANTA_DAYNIGHT__']> = {
      glow: null,
      light: null,
      giftDaylight: {},
    };
    window.__SANTA_DAYNIGHT__ = dayNightDebug;
    // The flown path as drawn in its two parts (specs/019 R5), and their glow: stronger on the
    // night side (specs/015 FR-016). Only Ježíšek's glow is shown; Santa's glow layers get no
    // data (switching to Ježíšek redraws everything), but their gradients are kept current.
    let flownPath: LngLatPair[] = [];
    let headPath: LngLatPair[] = [];
    const glowShown = () => useAppStore.getState().bringer === 'jezisek';
    const setGlow = (part: 'flown' | 'head') => {
      const layer = part === 'flown' ? TRAVELLED_GLOW_LAYER : TRAVELLED_GLOW_HEAD_LAYER;
      if (!map.getLayer(layer)) return;
      const colour = glowColour(useAppStore.getState().bringer);
      const gradient = glowGradient(part === 'flown' ? flownPath : headPath, tickSun, colour);
      // A hidden glow is not restyled: switching to Ježíšek redraws both parts (invalidate).
      if (glowShown()) map.setPaintProperty(layer, 'line-gradient', gradient);
      // The part that ends at Santa, for tests (contracts/daynight.md).
      if (part === 'head') dayNightDebug.glow = gradient;
    };
    const attach = async () => {
      await addJourneyLayers(map, route);
      // maplibre-gl is loaded lazily and already in memory here: take its Marker from it.
      const { Marker } = await import('maplibre-gl');
      if (cancelled) return;
      const santaMarker = createSantaMarker({
        Marker,
        map,
        bringer: useAppStore.getState().bringer,
        baseUrl: import.meta.env.BASE_URL,
      });
      santaMarkerRef.current = santaMarker;
      addRefreshmentLayers(map);
      addEncounterLayers(map);
      applyBringerStyle(map, useAppStore.getState().bringer);
      const dayNight = createDayNightController({
        map,
        nightLightsUrl: config.nightLightsUrl,
        getNowUtc: () => lastNowRef.current,
        onTick: (sun) => {
          tickSun = sun;
          setGlow('flown');
          setGlow('head');
          // The globe's atmosphere is brighter on the sunlit limb (specs/015 FR-017). The light
          // only affects the halo here (the style has no extrusions or hillshade).
          // A re-attach on the same style (gift-bringer switch) keeps the map's light: turn from
          // the light it has, not from scratch (independent review of f6a43fc).
          const live = map.getLight().position;
          const liveAzimuthal = Array.isArray(live) ? Number(live[1]) : Number.NaN;
          const near =
            lightAzimuthal ?? (Number.isFinite(liveAzimuthal) ? liveAzimuthal : undefined);
          const position = lightPositionForSun(sun, near);
          lightAzimuthal = position[1];
          map.setLight({ anchor: 'map', position });
          dayNightDebug.light = position;
          // Delivered gifts dim on the night side (specs/015 FR-015).
          // The stops source is built from this route (addJourneyLayers).
          const visited = lastStateRef.current?.stopsVisited ?? 0;
          for (const [id, daylight] of giftDaylightStates(route, visited, sun)) {
            map.setFeatureState({ source: STOPS_SOURCE, id }, { daylight });
            dayNightDebug.giftDaylight[id] = daylight;
          }
          if (container.current) {
            container.current.dataset.subsolar = `${sun.lat.toFixed(1)},${sun.lng.toFixed(1)}`;
          }
          // The terminator has moved: redraw even if nothing else on the map changed.
          map.triggerRepaint();
        },
      });
      dayNight.setPlan(useAppStore.getState().basemap, monitor.quality);
      // The sky under everything: Earth, its layers and the halo draw over it (specs/023 R3).
      sky.setClock(() => lastNowRef.current);
      sky.setPlan(skyPlan(monitor.quality));
      if (!map.getLayer(SKY_LAYER)) map.addLayer(sky, map.getLayersOrder()[0]);
      window.__SANTA_SKY__ = sky.debug;
      // Under the journey layers: the gift-bringer, his trail and gifts are never darkened.
      dayNight.add(TRAVELLED_GLOW_LAYER);
      dayNightRef.current = dayNight;
      // The open tile's landmark is not darkened either (specs/022).
      highlightRef.current?.raise();
      // The style's drawing order (custom layers included), for tests (contracts/daynight.md).
      if (container.current) container.current.dataset.layerOrder = map.getLayersOrder().join(',');
      const updater = createMapUpdater({
        route,
        projection,
        pathStepKm: () => (monitor.quality === 'low' ? LOW_QUALITY_STEP_KM : DEFAULT_PATH_STEP_KM),
        animate: () => monitor.quality === 'high',
        sink: {
          setPopping: (stopIndex, popping) => {
            map.setFeatureState({ source: STOPS_SOURCE, id: stopIndex }, { popping });
          },
          setPops: (collection) => {
            void geojsonSource(map, GIFT_POPS_SOURCE)?.setData(collection);
          },
          // setData resolves when the worker has applied the data; nothing waits for it.
          setSanta: (feature) => {
            // A DOM marker: moving it sends nothing to the map's workers (specs/019 US3).
            santaMarker.update(feature);
            // The flat home (specs/014): set again only when the gift-bringer or view changes.
            // And on each daylight tick, for its night-side dimming (specs/015 FR-014).
            const homeKey = `${useAppStore.getState().bringer}/${projection()}/${String(tickSun?.lng)}`;
            if (homeKey !== shownHomeKey) {
              const homeSource = geojsonSource(map, HOME_SOURCE);
              if (homeSource) {
                shownHomeKey = homeKey;
                const { baseRoute, bringer } = useAppStore.getState();
                void homeSource.setData(
                  homeFeature(baseRoute ?? route, bringer, projection(), tickSun ?? undefined),
                );
              }
            }
            const [lon = Number.NaN, lat = Number.NaN] = feature.geometry.coordinates;
            window.__SANTA_RENDERED__ = [lon, lat];
          },
          setTravelled: (feature) => {
            void geojsonSource(map, TRAVELLED_SOURCE)?.setData(feature);
            flownPath = feature.geometry.coordinates as LngLatPair[];
            if (glowShown()) {
              void geojsonSource(map, TRAVELLED_GLOW_SOURCE)?.setData(feature);
              setGlow('flown');
            }
          },
          setTravelledHead: (feature) => {
            void geojsonSource(map, TRAVELLED_HEAD_SOURCE)?.setData(feature);
            headPath = feature.geometry.coordinates as LngLatPair[];
            if (glowShown()) void geojsonSource(map, TRAVELLED_GLOW_HEAD_SOURCE)?.setData(feature);
            setGlow('head');
          },
          setVisited: (stopIndex, visited) => {
            map.setFeatureState({ source: STOPS_SOURCE, id: stopIndex }, { visited });
            // A gift delivered between daylight ticks is dimmed right away (specs/015 FR-015).
            const stop = route.stops[stopIndex];
            if (visited && tickSun && stop) {
              map.setFeatureState(
                { source: STOPS_SOURCE, id: stopIndex },
                { daylight: daylightAt(tickSun, stop.lat, stop.lon) },
              );
            }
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
        isChasing: () => useAppStore.getState().chase,
        onHandTurn: endChase,
        // While at home on the globe: the team on its floating island (specs/014).
        homeTarget: () => homeTarget.current,
        isReducedMotion: () => reducedMotionQuery()?.matches ?? false,
        getBringer: () => useAppStore.getState().bringer,
        raisePx: () => closeUpRaisePx(map.getCanvas().clientHeight),
      });
      followRef.current = follow;
      // Refreshments (specs/016 R7): the stands only when one gets used or the gift-bringer
      // changes; the helper and badge every frame while there is something to show.
      let shownStands = '';
      let overlayShown = false;
      const updateRefreshments = (state: JourneyState, nowUtc: number) => {
        const { bringer, route: shownRoute } = useAppStore.getState();
        const flown = shownRoute ?? route;
        const key = `${standsKey(flown, bringer, nowUtc)}/${String(flown === route)}`;
        if (key !== shownStands) {
          const source = geojsonSource(map, REFRESHMENT_STANDS_SOURCE);
          if (source) {
            shownStands = key;
            const stands = standsCollection(flown, bringer, nowUtc);
            void source.setData(stands);
            if (container.current)
              container.current.dataset.stands = String(stands.features.length);
          }
        }
        const overlay = overlayCollection(state, bringer, projection());
        if (overlay.features.length > 0 || overlayShown) {
          void geojsonSource(map, REFRESHMENT_OVERLAY_SOURCE)?.setData(overlay);
          overlayShown = overlay.features.length > 0;
        }
        if (shownViewRef.current === '2d') {
          // The flat view's refreshments, like the 3D layer's frame info (contracts).
          const helper = overlay.features.find((f) => f.properties.kind === 'helper');
          window.__SANTA_REFRESHMENT__ = {
            helper: helper ? (bringer === 'jezisek' ? 'angels' : 'plane') : null,
            helperShown: helper !== undefined,
            mugShown: overlay.features.some((f) => f.properties.kind === 'badge'),
            lift: 1,
            parked: false,
            stands: standPoints(flown).length,
          };
        }
        if (container.current) {
          container.current.dataset.refreshmentOverlay = overlay.features
            .map((f) => f.properties.icon)
            .join(',');
        }
      };
      // The flat encounter visitor (specs/024 R4): every frame while one is shown.
      let encounterShown = false;
      const updateEncounter = (state: JourneyState) => {
        const overlay = encounterOverlay(
          state,
          projection(),
          reducedMotionQuery()?.matches ?? false,
        );
        if (overlay.features.length > 0 || encounterShown) {
          void geojsonSource(map, ENCOUNTER_OVERLAY_SOURCE)?.setData(overlay);
          encounterShown = overlay.features.length > 0;
        }
        const icon = overlay.features[0]?.properties.icon ?? '';
        if (shownViewRef.current === '2d') {
          window.__SANTA_ENCOUNTER__ = {
            kind: overlay.features[0]?.properties.kind ?? null,
            shown: icon !== '',
          };
        }
        if (container.current && container.current.dataset.encounterOverlay !== icon) {
          container.current.dataset.encounterOverlay = icon;
        }
      };
      // Eases Santa's drawn direction after time jumps (specs/006 FR-010); new per attach.
      const turns = createTurnPresenter();
      const unsubscribeFrames = ticker.subscribe((computed, nowUtc) => {
        const frameMs = performance.now();
        monitor.frame(frameMs);
        const state = turns.present(computed, frameMs);
        lastStateRef.current = state;
        lastNowRef.current = nowUtc;
        updater.update(state, nowUtc);
        updateRefreshments(state, nowUtc);
        updateEncounter(state);
        dayNight.frame(nowUtc, monitor.quality);
        // Exposed for tests: how many cities carry a gift (specs/011 US1).
        const giftCount = String(state.stopsVisited);
        if (container.current && container.current.dataset.visitedGifts !== giftCount) {
          container.current.dataset.visitedGifts = giftCount;
        }
        follow.update(state, nowUtc);
        window.__SANTA_MAP_PITCH__ = map.getPitch();
        window.__SANTA_MAP_BEARING__ = map.getBearing();
        const center = map.getCenter();
        window.__SANTA_MAP_CENTER__ = [center.lng, center.lat];
        window.__SANTA_MAP_ZOOM__ = map.getZoom();
        // Sleigh-bell volume follows this camera (specs/007 R8).
        cameraProbe.set({
          center: { lng: center.lng, lat: center.lat },
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        });
        window.__SANTA_HEADING__ = state.headingDeg;
        // The 3D model draws Santa from this state: redraw every frame while it is shown, also
        // still (low quality) and when nothing else on the map changes.
        if (modelRef.current.presentation === 'ready' && shownViewRef.current === '3d') {
          map.triggerRepaint();
        }
      });
      // Christmas lights on the flown path (specs/011 US3): animated in high quality only.
      const lights = createLightsAnimator({
        setFrame: (step, still) => {
          // The chosen gift-bringer's trail: lights or golden stardust (specs/012 FR-015).
          const bringer = useAppStore.getState().bringer;
          const image = trailImage(bringer);
          if (!map.hasImage(image)) return;
          map.updateImage(
            image,
            bringer === 'jezisek'
              ? cachedStardustFrame(step, still)
              : cachedLightsFrame(step, still),
          );
          if (container.current) {
            container.current.dataset.trail = image === LIGHTS_IMAGE ? 'lights' : 'stardust';
            container.current.dataset.lightsStep = String(step);
            container.current.dataset.lightsStill = String(still);
          }
        },
        schedule: (fn, ms) => {
          const id = window.setInterval(fn, ms);
          return () => {
            window.clearInterval(id);
          };
        },
      });
      lights.setQuality(monitor.quality);
      const unsubscribeLights = monitor.subscribe((q) => {
        lights.setQuality(q);
      });
      const unbindStops = bindStopClicks(
        map,
        (index) => {
          useAppStore.getState().selectStop(index);
        },
        {
          layer: REFRESHMENT_STANDS_LAYER,
          onSelect: (index) => {
            useAppStore.getState().selectStand(index);
          },
        },
        {
          layers: [LANDMARK_LAYER, HIGHLIGHT_LAYER],
          onSelect: (id) => {
            useAppStore.getState().selectLandmark(id);
          },
        },
      );
      unsubscribe = () => {
        unsubscribeFrames();
        santaMarker.remove();
        if (santaMarkerRef.current === santaMarker) santaMarkerRef.current = null;
        cameraProbe.clear();
        follow.dispose();
        if (followRef.current === follow) followRef.current = null;
        unbindStops();
        unsubscribeLights();
        lights.dispose();
        if (dayNightRef.current === dayNight) dayNightRef.current = null;
        delete container.current?.dataset.journeyReady;
        delete container.current?.dataset.nextStop;
      };
      ticker.refresh();
      model.sync();
      model.start();
      // Signal (for tests and debugging) that layers, updater and follow are attached.
      if (container.current) container.current.dataset.journeyReady = 'true';
      setLayersReady(true);
    };

    const model = sleighModel({
      map,
      container,
      model: modelRef,
      shownView: shownViewRef,
      lastState: lastStateRef,
      lastNow: lastNowRef,
      homeTarget,
      follow: followRef,
      quality: () => monitor.quality,
      route,
      updater: updaterRef,
      santaMarker: santaMarkerRef,
    });
    attach().catch((error: unknown) => {
      console.error('Journey layers could not be added:', error);
      // A failure after the marker was made must not leave a second Santa on the next attach.
      if (!unsubscribe) {
        santaMarkerRef.current?.remove();
        santaMarkerRef.current = null;
      }
    });
    // The style is destroyed the moment the WebGL context is lost: stop updating it right away,
    // not a React render later, so no frame touches the missing style (specs/010 FR-005). The
    // rebuilt style re-runs this effect (styleGeneration).
    const onContextLost = () => {
      cancelled = true;
      unsubscribe?.();
      unsubscribe = undefined;
    };
    map.on('webglcontextlost', onContextLost);

    return () => {
      cancelled = true;
      map.off('webglcontextlost', onContextLost);
      unsubscribe?.();
    };
  }, [map, styleReady, styleGeneration, ticker, route, monitor, config.nightLightsUrl, sky]);

  // The gift-bringer shown (specs/012), for tests and debugging like data-view; the journey
  // layers are dressed for him (picture, trail, gifts) and the globe redraws his figure.
  useEffect(() => {
    if (container.current) {
      container.current.dataset.bringer = bringer;
      container.current.dataset.trail = bringer === 'jezisek' ? 'stardust' : 'lights';
      // Only Ježíšek's stardust has a glow under it (user feedback on specs/016).
      container.current.dataset.trailGlow = bringer === 'jezisek' ? 'on' : 'off';
    }
    if (!map || !styleReady || !layersReady) return;
    try {
      applyBringerStyle(map, bringer);
      santaMarkerRef.current?.setBringer(bringer);
      // The glow colour and the home's daylight belong to the gift-bringer (specs/015); Ježíšek's
      // glow gets its path data only from the next full redraw (specs/019 R5).
      updaterRef.current?.invalidate();
      dayNightRef.current?.invalidate();
      map.triggerRepaint();
    } catch (error) {
      console.error('Gift-bringer could not be shown:', error);
    }
  }, [map, styleReady, layersReady, bringer]);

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
      { atmosphere: quality === 'high', resetCamera: appliedViewRef.current !== view },
    );
    appliedViewRef.current = view;
    // On the globe the camera may centre on the North Pole, where Santa's home is (specs/014).
    // The limits are fixed, and read here: inside the constraint they would ask for the drawn camera,
    // which is constrained itself while following locks its centre (follow.ts), without end.
    const minZoom = map.getMinZoom();
    const maxZoom = map.getMaxZoom();
    map.setTransformConstrain(
      shown === '3d'
        ? (lngLat, zoom) => {
            const c = poleConstrain(lngLat.lng, lngLat.lat, zoom, minZoom, maxZoom);
            // maplibre-gl is loaded lazily: build the LngLat from the instance's own class.
            const Point = lngLat.constructor as typeof LngLat;
            return { center: new Point(c.lng, c.lat), zoom: c.zoom };
          }
        : null,
    );
    window.__SANTA_MAP_PITCH__ = map.getPitch();
    window.__SANTA_MAP_BEARING__ = map.getBearing();
    if (container.current) {
      container.current.dataset.view = shown;
      container.current.dataset.quality = quality;
    }
    shownViewRef.current = shown;
    setShownView(shown);
    const model = sleighModel({
      map,
      container,
      model: modelRef,
      shownView: shownViewRef,
      lastState: lastStateRef,
      lastNow: lastNowRef,
      homeTarget,
      follow: followRef,
      quality: () => monitor.quality,
      route,
      updater: updaterRef,
      santaMarker: santaMarkerRef,
    });
    model.sync();
    model.start();
    updaterRef.current?.invalidate();
    dayNightRef.current?.invalidate();
  }, [map, styleReady, styleGeneration, view, quality, monitor, route]);

  // Free camera (specs/005): one orbit handler per map, on the element MapLibre listens on.
  useEffect(() => {
    if (!map) return;
    const orbit = createOrbitHandler({
      target: map.getCanvasContainer(),
      map,
      isActive: () => shownViewRef.current === '3d' && useAppStore.getState().follow,
      isChasing: () => useAppStore.getState().chase,
      onHandTurn: endChase,
      isLowQuality: () => monitor.quality === 'low',
    });
    orbitRef.current = orbit;
    return () => {
      orbit.dispose();
      orbitRef.current = null;
    };
  }, [map, monitor]);

  // Which camera inputs are on (research R5): after the view effect above, so the shown view is
  // known. The 2D map keeps today's flat, north-up inputs (FR-014).
  useEffect(() => {
    if (!map || !styleReady) return;
    applyCameraControls(map, cameraControlPlan(shownViewRef.current ?? '2d', follow));
    orbitRef.current?.sync();
  }, [map, styleReady, styleGeneration, view, quality, follow]);

  // Geography names (specs/020 US2, US3): added once the place data is there, again on every new
  // style (a WebGL context restore rebuilds it). The basemap effect below restyles them.
  const places = useAppStore((s) => s.places);
  useEffect(() => {
    if (!map || !styleReady || places === 'loading' || places === 'failed') return;
    let cancelled = false;
    let stopHighlight: (() => void) | undefined;
    addPlaceLayers(map, places.data, useAppStore.getState().basemap, loadImage, () => cancelled)
      .then(() => {
        if (cancelled) return;
        // The open tile's landmark stands out, however the tile was opened (specs/022 FR-006).
        const highlight = createLandmarkHighlight({
          map,
          landmarks: places.data.landmarks,
          isStill: () => monitor.quality === 'low',
        });
        highlightRef.current = highlight;
        const showHighlight = (id: string | null) => {
          highlight.set(id);
          if (!container.current) return;
          if (id === null) delete container.current.dataset.highlight;
          else container.current.dataset.highlight = id;
        };
        showHighlight(useAppStore.getState().selectedLandmark);
        const unsubscribe = useAppStore.subscribe((state, before) => {
          if (state.selectedLandmark !== before.selectedLandmark) {
            showHighlight(state.selectedLandmark);
          }
        });
        stopHighlight = () => {
          unsubscribe();
          highlight.remove();
          highlightRef.current = null;
        };
        // The basemap may have changed while the pictures loaded.
        applyPlacePaint(map, useAppStore.getState().basemap);
        const at = new Map(places.data.landmarks.map((l) => [l.id, l.at]));
        window.__SANTA_GEO__ = {
          layers: PLACE_LAYERS.filter((id) => map.getLayer(id)),
          rendered: () =>
            map
              .queryRenderedFeatures({ layers: PLACE_LAYERS.filter((id) => map.getLayer(id)) })
              .map((f) => ({ layer: f.layer.id, name: String(f.properties.name) })),
          landmarkPoint: (id) => {
            const lngLat = at.get(id);
            if (!lngLat) return null;
            const point = map.project([lngLat[0], lngLat[1]]);
            return [point.x, point.y];
          },
          layerOrder: () => map.getLayersOrder(),
          ring: () => {
            const [feature] = map.queryRenderedFeatures({ layers: [RING_LAYER] });
            return feature
              ? {
                  id: String(feature.properties.id),
                  pulsing:
                    map.getPaintProperty(PULSE_LAYER, 'circle-radius') !== RING_PX ||
                    map.getPaintProperty(PULSE_LAYER, 'circle-stroke-opacity') !== 0,
                }
              : null;
          },
          landmarksInView: () =>
            container.current
              ? readLandmarksInView(map, container.current, places.data.landmarks)
              : [],
        };
        if (container.current) container.current.dataset.places = 'ready';
      })
      .catch((error: unknown) => {
        console.error('Place names could not be added:', error);
      });
    // A lost WebGL context destroys the style at once: leave it alone until it is rebuilt and this
    // effect runs again (specs/010 FR-005).
    const stop = () => {
      cancelled = true;
      stopHighlight?.();
      stopHighlight = undefined;
    };
    map.on('webglcontextlost', stop);
    return () => {
      map.off('webglcontextlost', stop);
      stop();
    };
  }, [map, styleReady, styleGeneration, places, monitor]);

  // Landmark tiles that open by themselves (specs/022 US1).
  useLandmarkTour(map, container);

  // Night map / satellite (specs/004): layer visibility and paint only, the same in both views.
  useEffect(() => {
    if (!map || !styleReady) return;
    applyBasemap(map, basemap);
    if (container.current) container.current.dataset.basemap = basemap;
  }, [map, styleReady, styleGeneration, basemap]);

  // Day and night follow the basemap and the rendering quality (specs/015 R5, R11).
  useEffect(() => {
    if (!layersReady) return;
    dayNightRef.current?.setPlan(basemap, quality);
    // Low quality keeps the stars, without twinkle or Milky Way (specs/023 FR-010).
    sky.setPlan(skyPlan(quality));
  }, [layersReady, styleGeneration, basemap, quality, sky]);

  // Low quality adds no animation: imagery tiles appear without a fade (specs/004 Edge Cases).
  useEffect(() => {
    if (!map || !styleReady) return;
    map.setPaintProperty(SATELLITE_LAYER, 'raster-fade-duration', imageryFadeMs(quality));
  }, [map, styleReady, styleGeneration, quality]);

  // A lost WebGL context destroys the style, the 3D team's layer included (MapLibre cannot restore
  // custom layers). Forget it, so the rebuilt style gets a new team through the usual first-display
  // path; a fresh object makes a load still in flight discard its result. A loss is not a model
  // failure, but a real earlier failure stays (specs/010 FR-001, FR-002).
  useEffect(() => {
    if (!map) return;
    const onContextLost = () => {
      // A real loss has already destroyed the style (layer onRemove included). A worker restart
      // reports a loss too, but replaces the style without onRemove: remove the layer from the
      // old style while it still exists, so its three.js resources are freed.
      const layerId = modelRef.current.layer?.id;
      try {
        // map.style is null after a real loss, despite its declared type.
        const style = (map as { style: unknown }).style;
        if (layerId && style && map.getLayer(layerId)) map.removeLayer(layerId);
      } catch (error) {
        console.error('3D sleigh layer could not be removed:', error);
      }
      const failed = modelRef.current.presentation === 'failed';
      modelRef.current = { presentation: failed ? 'failed' : 'idle', layer: null };
      const element = container.current;
      if (!element) return;
      element.dataset.santaModel = modelRef.current.presentation;
      delete element.dataset.santaModelShown;
    };
    map.on('webglcontextlost', onContextLost);
    return () => {
      map.off('webglcontextlost', onContextLost);
    };
  }, [map]);

  // A new map (config change) starts without the model.
  useEffect(
    () => () => {
      modelRef.current = { presentation: 'idle', layer: null };
      appliedViewRef.current = null;
    },
    [map],
  );

  // Low quality also renders fewer pixels on high-density screens, the lever that most helps
  // phone GPUs. High quality leaves MapLibre on the live devicePixelRatio (no override), so page
  // zoom and moving between screens keep working.
  useEffect(() => {
    if (!map || quality !== 'low') return;
    let query: MediaQueryList | undefined;
    let cancel: (() => void) | undefined;
    const apply = () => {
      cancel?.();
      cancel = whenStill(map, () => {
        map.setPixelRatio(Math.min(window.devicePixelRatio, LOW_QUALITY_MAX_PIXEL_RATIO));
      });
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
      cancel?.();
      query?.removeEventListener('change', apply);
      whenStill(map, () => {
        // MapLibre documents null as "no override".
        map.setPixelRatio(null as unknown as number);
      });
    };
  }, [map, quality]);

  // Highlight the visitor's chosen stop (My location).
  useEffect(() => {
    if (!map || !styleReady || !layersReady) return;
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
  }, [map, styleReady, styleGeneration, layersReady, areaIndex, route]);

  // Compass (FR-008): ends the chase view (FR-011); while following, the follow controller turns
  // the camera back frame by frame, otherwise one ease (instant in low quality).
  const resetCamera = () => {
    if (!map) return;
    useAppStore.getState().setChase(false);
    if (followRef.current?.resetView()) return;
    map.easeTo({ bearing: 0, pitch: 0, ...(monitor.quality === 'low' ? { duration: 0 } : {}) });
  };

  return (
    <>
      <div
        ref={container}
        className="map"
        data-testid="map"
        role="region"
        aria-label={`Map of ${BRINGER_TEXT[bringer].possessive} journey`}
      />
      {map && styleReady && shownView === '3d' && <CompassButton map={map} onReset={resetCamera} />}
    </>
  );
}
