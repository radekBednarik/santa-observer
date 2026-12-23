// Application UI state (plan.md, data-model.md). Journey state itself is derived each frame by
// the ticker; the store only holds a once-per-second snapshot for panels.
import { create } from 'zustand';
import {
  bringerRoute,
  createPreviewClock,
  type Basemap,
  type Bringer,
  departureUtc,
  type FlyoverIndex,
  type PlaceData,
  returnUtc,
  seasonYear,
  type JourneyState,
  type PreviewClock,
  type Route,
} from '@santa/core';
import type { AppConfig } from '../services/config.ts';
import { loadPreferences, loadSavedBringer, savePreferences } from '../services/preferences.ts';
import { GLOBE_NOTICE, PREVIEW_ENDED_NOTICE } from './notices.ts';

export type Mode = 'live' | 'preview';
export type View = '2d' | '3d';
export type LoadStatus = 'loading' | 'ready' | 'error';
export type LoadError = 'invalid' | 'unavailable';

/** The place data for the flyover readout and the geography names (specs/020 research R4). */
export type PlacesState = { data: PlaceData; index: FlyoverIndex } | 'loading' | 'failed';

export interface Notice {
  /** Stable id: pushing the same id again replaces the notice instead of stacking it. */
  id: string;
  message: string;
}

export interface AppState {
  status: LoadStatus;
  loadError: LoadError | null;
  /** The loaded route: Santa's (specs/012). */
  baseRoute: Route | null;
  /** The route of the chosen gift-bringer; everything downstream reads this one (specs/012). */
  route: Route | null;
  /** Santa or Ježíšek (specs/012 FR-002); persisted. */
  bringer: Bringer;
  config: AppConfig | null;
  mode: Mode;
  /** The running preview clock while mode is 'preview' (FR-023). */
  previewClock: PreviewClock | null;
  /** The view on screen (forced to '2d' when 3D cannot be shown). */
  view: View;
  /** The visitor's own choice, persisted (FR-016); a forced 2D fallback never overwrites it. */
  preferredView: View;
  follow: boolean;
  /** "Behind Santa" (specs/005): the globe turns with Santa; implies `follow`; persisted. */
  chase: boolean;
  /** Night map or satellite imagery (specs/004), the same in both views; persisted. */
  basemap: Basemap;
  /** Bells and effects on or off (specs/007 FR-009, specs/027 FR-015); on by default; persisted. */
  sound: boolean;
  /** Background music on or off (specs/027 FR-008); on by default; persisted. */
  music: boolean;
  /** Snowfall switch (specs/011 FR-026); on by default; persisted. */
  snow: boolean;
  /** Landmark cards open by themselves on the globe (specs/022); on by default; persisted. */
  autoLandmarks: boolean;
  /** The map's rendering quality (specs/011 R6): snowfall stops in low quality. Not persisted. */
  renderQuality: 'high' | 'low';
  selectedStopIndex: number | null;
  /** The refreshment stand whose card is open (specs/016 FR-012): index into route.refreshments. */
  selectedStandIndex: number | null;
  /** The landmark whose fact card is open (specs/020 FR-010): a landmark id. */
  selectedLandmark: string | null;
  /**
   * Who opened that card (specs/022 research R4): the visitor, the tour (`auto`), or the tour with
   * the visitor then choosing the landmark to keep it (`kept`). Meaningless while none is open.
   */
  landmarkOrigin: 'visitor' | 'auto' | 'kept';
  /** Loaded after the first render; 'failed' hides the feature quietly (specs/020 FR-017). */
  places: PlacesState;
  areaStopIndex: number | null;
  /** Whether the My location panel is open (closed when a stop is selected: one card at a time). */
  locationPanelOpen: boolean;
  /** The how-to-use guide is shown (specs/013); its "seen" version is stored on its own. */
  guideOpen: boolean;
  /** How the guide was opened: by itself on a first visit or by the button (focus return). */
  guideTrigger: 'auto' | 'button' | null;
  notices: Notice[];
  /** null until detected. */
  webgl2Supported: boolean | null;
  /** false once enabling the globe projection has failed (FR-015). */
  globeSupported: boolean;
  /** Journey state, refreshed each clock second for panels (at most twice per real second). */
  snapshot: JourneyState | null;
  /** The instant `snapshot` was computed for (UTC ms), e.g. for countdowns. */
  snapshotNowUtc: number | null;

  ready(route: Route, config: AppConfig): void;
  fail(reason: LoadError): void;
  setView(view: View): void;
  setFollow(follow: boolean): void;
  /** Turning it on also turns following on (FR-009). */
  setChase(chase: boolean): void;
  setBasemap(basemap: Basemap): void;
  setSound(sound: boolean): void;
  setMusic(music: boolean): void;
  setSnow(snow: boolean): void;
  /** Turning it off also closes a card that opened by itself (specs/022 FR-009). */
  setAutoLandmarks(autoLandmarks: boolean): void;
  /** Swap the gift-bringer; a running preview continues at the same point of his night. */
  setBringer(bringer: Bringer): void;
  setRenderQuality(quality: 'high' | 'low'): void;
  selectStop(index: number | null): void;
  /** Open (or close with null) a stand's card; one card at a time (specs/016 FR-012). */
  selectStand(index: number | null): void;
  /** Open (or close with null) a landmark's fact card; one card at a time (specs/020). */
  selectLandmark(id: string | null): void;
  /**
   * The tour's own open and close (specs/022 FR-010): never replaces or closes a card or panel the
   * visitor opened.
   */
  showAutoLandmark(id: string | null): void;
  setPlaces(places: PlacesState): void;
  setLocationPanelOpen(open: boolean): void;
  openGuide(trigger: 'auto' | 'button'): void;
  closeGuide(): void;
  setArea(index: number | null): void;
  setWebgl2Supported(supported: boolean): void;
  /** The globe projection could not be enabled: fall back to 2D for good and explain why. */
  markGlobeUnsupported(): void;
  /** Start a preview; refused (false) while the live journey is underway (FR-025). */
  startPreview(): boolean;
  exitPreview(): void;
  /** Live departure arrived during a preview: back to live, with a notice. */
  endPreviewForLiveDeparture(): void;
  setSnapshot(snapshot: JourneyState, nowUtc: number): void;
  pushNotice(notice: Notice): void;
  dismissNotice(id: string): void;
}

export const initialAppState = {
  status: 'loading',
  loadError: null,
  baseRoute: null,
  route: null,
  bringer: 'santa',
  config: null,
  mode: 'live',
  previewClock: null,
  view: '2d',
  preferredView: '2d',
  follow: true,
  chase: false,
  basemap: 'night',
  sound: true,
  music: true,
  snow: true,
  autoLandmarks: true,
  renderQuality: 'high',
  selectedStopIndex: null,
  selectedStandIndex: null,
  selectedLandmark: null,
  landmarkOrigin: 'visitor',
  places: 'loading',
  areaStopIndex: null,
  locationPanelOpen: false,
  guideOpen: false,
  guideTrigger: null,
  notices: [],
  webgl2Supported: null,
  globeSupported: true,
  snapshot: null,
  snapshotNowUtc: null,
} satisfies Partial<AppState>;

/** Persist the device-local preferences (FR-016); the area is stored as a stop id. */
function persist(state: AppState): void {
  const areaStopId =
    state.areaStopIndex === null ? undefined : state.route?.stops[state.areaStopIndex]?.id;
  savePreferences({
    view: state.preferredView,
    follow: state.follow,
    basemap: state.basemap,
    chase: state.chase,
    sound: state.sound,
    music: state.music,
    snow: state.snow,
    autoLandmarks: state.autoLandmarks,
    bringer: state.bringer,
    ...(areaStopId === undefined ? {} : { areaStopId }),
  });
}

const canShowGlobe = (state: AppState) => state.webgl2Supported !== false && state.globeSupported;

export const useAppStore = create<AppState>()((set, get) => ({
  ...initialAppState,
  bringer: loadSavedBringer(),
  ready: (route, config) => {
    // Restore the saved view, follow mode and area on load (FR-016).
    const prefs = loadPreferences(route);
    const areaIndex = prefs.areaStopId
      ? route.stops.findIndex((stop) => stop.id === prefs.areaStopId)
      : -1;
    set((state) => ({
      status: 'ready',
      loadError: null,
      baseRoute: route,
      route: bringerRoute(route, prefs.bringer),
      bringer: prefs.bringer,
      config,
      view: prefs.view === '3d' && canShowGlobe(state) ? '3d' : '2d',
      preferredView: prefs.view,
      follow: prefs.follow,
      // Chase implies following (data-model.md).
      chase: prefs.chase && prefs.follow,
      basemap: prefs.basemap,
      sound: prefs.sound,
      music: prefs.music,
      snow: prefs.snow,
      autoLandmarks: prefs.autoLandmarks,
      areaStopIndex: areaIndex >= 0 ? areaIndex : null,
    }));
  },
  fail: (reason) => {
    set({ status: 'error', loadError: reason });
  },
  setView: (view) => {
    // data-model.md: 3D is never selected when the device cannot show it.
    if (view === '3d' && !canShowGlobe(get())) {
      // Shown in 2D, and the visitor's saved choice is left as it was.
      set({ view: '2d' });
      get().pushNotice(GLOBE_NOTICE);
      return;
    }
    set({ view, preferredView: view });
    persist(get());
  },
  setFollow: (follow) => {
    // Turning following off ends the chase view too (FR-011).
    set(follow ? { follow } : { follow, chase: false });
    persist(get());
  },
  setChase: (chase) => {
    set(chase ? { chase, follow: true } : { chase });
    persist(get());
  },
  setBasemap: (basemap) => {
    set({ basemap });
    persist(get());
  },
  setSound: (sound) => {
    set({ sound });
    persist(get());
  },
  setMusic: (music) => {
    set({ music });
    persist(get());
  },
  setSnow: (snow) => {
    set({ snow });
    persist(get());
  },
  setAutoLandmarks: (autoLandmarks) => {
    set({ autoLandmarks });
    if (!autoLandmarks) get().showAutoLandmark(null);
    persist(get());
  },
  setBringer: (bringer) => {
    const { bringer: current, baseRoute, route: oldRoute, mode, previewClock } = get();
    if (bringer === current) return;
    const route = baseRoute ? bringerRoute(baseRoute, bringer) : null;
    let nextClock = previewClock;
    if (mode === 'preview' && previewClock && route && oldRoute) {
      // Same point of the other night: the same time elapsed since departure (spec edge cases).
      const now = previewClock.now();
      const year = seasonYear(now);
      const start = departureUtc(route, year);
      nextClock = createPreviewClock({
        startUtc: start,
        endUtc: returnUtc(route, year),
        atUtc: start + (now - departureUtc(oldRoute, year)),
        speed: previewClock.speed,
        paused: previewClock.status === 'paused',
      });
    }
    set({ bringer, route, previewClock: nextClock });
    persist(get());
  },
  setRenderQuality: (renderQuality) => {
    if (get().renderQuality !== renderQuality) set({ renderQuality });
  },
  selectStop: (selectedStopIndex) => {
    set(
      selectedStopIndex === null
        ? { selectedStopIndex }
        : {
            selectedStopIndex,
            selectedStandIndex: null,
            selectedLandmark: null,
            locationPanelOpen: false,
          },
    );
  },
  selectStand: (selectedStandIndex) => {
    set(
      selectedStandIndex === null
        ? { selectedStandIndex }
        : {
            selectedStandIndex,
            selectedStopIndex: null,
            selectedLandmark: null,
            locationPanelOpen: false,
          },
    );
  },
  selectLandmark: (selectedLandmark) => {
    const { selectedLandmark: open, landmarkOrigin: origin } = get();
    set(
      selectedLandmark === null
        ? { selectedLandmark }
        : {
            selectedLandmark,
            landmarkOrigin: open === selectedLandmark && origin !== 'visitor' ? 'kept' : 'visitor',
            selectedStopIndex: null,
            selectedStandIndex: null,
            locationPanelOpen: false,
          },
    );
  },
  showAutoLandmark: (selectedLandmark) => {
    const s = get();
    const visitors =
      s.selectedStopIndex !== null ||
      s.selectedStandIndex !== null ||
      s.locationPanelOpen ||
      (s.selectedLandmark !== null && s.landmarkOrigin !== 'auto');
    if (!visitors) set({ selectedLandmark, landmarkOrigin: 'auto' });
  },
  setPlaces: (places) => {
    set({ places });
  },
  openGuide: (guideTrigger) => {
    set({ guideOpen: true, guideTrigger });
  },
  closeGuide: () => {
    set({ guideOpen: false });
  },
  setLocationPanelOpen: (locationPanelOpen) => {
    set(
      locationPanelOpen
        ? {
            locationPanelOpen,
            selectedStopIndex: null,
            selectedStandIndex: null,
            selectedLandmark: null,
          }
        : { locationPanelOpen },
    );
  },
  setArea: (areaStopIndex) => {
    set({ areaStopIndex });
    persist(get());
  },
  startPreview: () => {
    const { mode, snapshot, snapshotNowUtc, route } = get();
    if (mode === 'preview') return true;
    // The season comes from the injected clock's time (Principle I): no snapshot yet, no preview.
    if (!route || snapshotNowUtc === null) return false;
    // FR-025: no preview while the live journey is underway.
    if (snapshot?.phase === 'in-flight' || snapshot?.phase === 'at-stop') return false;
    const year = seasonYear(snapshotNowUtc);
    set({
      mode: 'preview',
      previewClock: createPreviewClock({
        startUtc: departureUtc(route, year),
        endUtc: returnUtc(route, year),
      }),
    });
    return true;
  },
  exitPreview: () => {
    set({ mode: 'live', previewClock: null });
  },
  endPreviewForLiveDeparture: () => {
    set({ mode: 'live', previewClock: null });
    get().pushNotice(PREVIEW_ENDED_NOTICE);
  },
  markGlobeUnsupported: () => {
    // Not persisted: a one-off globe failure should not overwrite the visitor's saved choice.
    set({ globeSupported: false, view: '2d' });
    get().pushNotice(GLOBE_NOTICE);
  },
  setWebgl2Supported: (webgl2Supported) => {
    // data-model.md: the view is forced to 2D when 3D cannot be shown.
    set(webgl2Supported ? { webgl2Supported } : { webgl2Supported, view: '2d' });
  },
  setSnapshot: (snapshot, snapshotNowUtc) => {
    set({ snapshot, snapshotNowUtc });
  },
  pushNotice: (notice) => {
    set((state) => ({ notices: [...state.notices.filter((n) => n.id !== notice.id), notice] }));
  },
  dismissNotice: (id) => {
    set((state) => ({ notices: state.notices.filter((n) => n.id !== id) }));
  },
}));
