import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  arrivalUtc,
  bringerRoute,
  departureUtc,
  getJourneyState,
  parseRoute,
  returnUtc,
} from '@santa/core';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { initialAppState, useAppStore } from './store.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const KEY = 'santa-observer:prefs:v1';
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;

afterEach(() => {
  useAppStore.setState(initialAppState);
});

describe('app store', () => {
  it('replaces a notice with the same id instead of stacking it', () => {
    const store = useAppStore.getState();
    store.pushNotice({ id: 'tiles', message: 'Map tiles could not be loaded.' });
    store.pushNotice({ id: 'time', message: 'Time not verified.' });
    store.pushNotice({ id: 'tiles', message: 'Still no map tiles.' });
    expect(useAppStore.getState().notices).toEqual([
      { id: 'time', message: 'Time not verified.' },
      { id: 'tiles', message: 'Still no map tiles.' },
    ]);
    useAppStore.getState().dismissNotice('time');
    expect(useAppStore.getState().notices.map((n) => n.id)).toEqual(['tiles']);
  });

  it('forces the 2D view when WebGL2 is unsupported', () => {
    useAppStore.getState().setView('3d');
    useAppStore.getState().setWebgl2Supported(false);
    expect(useAppStore.getState()).toMatchObject({ view: '2d', webgl2Supported: false });
  });

  it('refuses to select 3D once WebGL2 is known to be unsupported', () => {
    useAppStore.getState().setWebgl2Supported(false);
    useAppStore.getState().setView('3d');
    expect(useAppStore.getState().view).toBe('2d');
  });

  it('keeps the chosen view when WebGL2 is supported', () => {
    useAppStore.getState().setView('3d');
    useAppStore.getState().setWebgl2Supported(true);
    expect(useAppStore.getState().view).toBe('3d');
  });

  it('opens and closes the guide without touching the saved preferences (specs/013)', () => {
    localStorage.clear();
    const store = useAppStore.getState();
    store.openGuide('button');
    expect(useAppStore.getState()).toMatchObject({ guideOpen: true, guideTrigger: 'button' });
    useAppStore.getState().closeGuide();
    expect(useAppStore.getState()).toMatchObject({ guideOpen: false, guideTrigger: 'button' });
    expect(localStorage.length).toBe(0);
  });

  it('shows one card at a time: My location and stop details close each other', () => {
    useAppStore.getState().selectStop(4);
    useAppStore.getState().setLocationPanelOpen(true);
    expect(useAppStore.getState()).toMatchObject({
      locationPanelOpen: true,
      selectedStopIndex: null,
    });
    useAppStore.getState().selectStop(7);
    expect(useAppStore.getState()).toMatchObject({
      locationPanelOpen: false,
      selectedStopIndex: 7,
    });
  });

  it('shows one card at a time: a landmark card closes the others and they close it (specs/020)', () => {
    useAppStore.getState().selectStop(4);
    useAppStore.getState().selectLandmark('pyramids-giza');
    expect(useAppStore.getState()).toMatchObject({
      selectedLandmark: 'pyramids-giza',
      selectedStopIndex: null,
      selectedStandIndex: null,
      locationPanelOpen: false,
    });
    useAppStore.getState().selectStand(1);
    expect(useAppStore.getState()).toMatchObject({ selectedLandmark: null, selectedStandIndex: 1 });
    useAppStore.getState().selectLandmark('uluru');
    useAppStore.getState().setLocationPanelOpen(true);
    expect(useAppStore.getState()).toMatchObject({
      selectedLandmark: null,
      locationPanelOpen: true,
    });
    useAppStore.getState().selectLandmark('uluru');
    useAppStore.getState().selectStop(9);
    expect(useAppStore.getState()).toMatchObject({ selectedLandmark: null, selectedStopIndex: 9 });
    useAppStore.getState().selectLandmark('uluru');
    useAppStore.getState().selectLandmark(null);
    expect(useAppStore.getState()).toMatchObject({
      selectedLandmark: null,
      selectedStopIndex: null,
    });
  });

  it('holds the place data once loaded, or remembers that it failed (specs/020 FR-017)', () => {
    expect(useAppStore.getState().places).toBe('loading');
    useAppStore.getState().setPlaces('failed');
    expect(useAppStore.getState().places).toBe('failed');
  });

  describe('view switching (US2)', () => {
    afterEach(() => {
      localStorage.clear();
    });

    it('keeps follow mode and the selected stop when switching views', () => {
      useAppStore.setState({ follow: false, selectedStopIndex: 12, webgl2Supported: true });
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState()).toMatchObject({
        view: '3d',
        follow: false,
        selectedStopIndex: 12,
      });
      useAppStore.getState().setView('2d');
      expect(useAppStore.getState()).toMatchObject({
        view: '2d',
        follow: false,
        selectedStopIndex: 12,
      });
    });

    it('stays in 2D and explains why when 3D is requested but unsupported', () => {
      useAppStore.getState().setWebgl2Supported(false);
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState().view).toBe('2d');
      expect(useAppStore.getState().notices.map((n) => n.id)).toContain('globe-unsupported');
    });

    it('persists the view choice to localStorage (santa-observer:prefs:v1)', () => {
      useAppStore.setState({ webgl2Supported: true });
      useAppStore.getState().setView('3d');
      const stored = JSON.parse(localStorage.getItem('santa-observer:prefs:v1') ?? '{}') as {
        view?: string;
      };
      expect(stored.view).toBe('3d');
    });
  });

  describe('preferences (FR-016)', () => {
    afterEach(() => {
      localStorage.clear();
    });

    it('restores the saved view, follow mode and area when the route is ready', () => {
      const area = route.stops[42]!;
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: false, areaStopId: area.id }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({
        view: '3d',
        follow: false,
        areaStopIndex: 42,
      });
    });

    it('falls back to 2D when a saved 3D view meets a device without WebGL2 (and keeps the saved choice)', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setWebgl2Supported(false);
      expect(useAppStore.getState().view).toBe('2d');
      expect(saved().view).toBe('3d');
    });

    it('marks the globe unsupported: 2D, a notice, and the saved choice untouched', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().markGlobeUnsupported();
      expect(useAppStore.getState().view).toBe('2d');
      expect(useAppStore.getState().notices.map((n) => n.id)).toContain('globe-unsupported');
      expect(saved().view).toBe('3d');
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState().view).toBe('2d');
      // Later preference writes (e.g. a drag turning follow off) keep the saved 3D choice.
      useAppStore.getState().setFollow(false);
      useAppStore.getState().setArea(3);
      expect(saved().view).toBe('3d');
    });

    it('keeps the saved 3D choice on a device without WebGL2 after other changes', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setWebgl2Supported(false);
      useAppStore.getState().setFollow(false);
      expect(useAppStore.getState().view).toBe('2d');
      expect(saved().view).toBe('3d');
    });

    it('persists follow mode and the area as a stop id', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setFollow(false);
      useAppStore.getState().setArea(7);
      // First visit (specs/007 FR-023): the satellite globe; following off also ends the chase.
      expect(saved()).toEqual({
        view: '3d',
        follow: false,
        basemap: 'satellite',
        chase: false,
        sound: true,
        music: true,
        snow: true,
        autoLandmarks: true,
        bringer: 'santa',
        areaStopId: route.stops[7]!.id,
      });
      useAppStore.getState().setArea(null);
      expect(saved()).toEqual({
        view: '3d',
        follow: false,
        basemap: 'satellite',
        chase: false,
        sound: true,
        music: true,
        snow: true,
        autoLandmarks: true,
        bringer: 'santa',
      });
    });
  });

  describe('sound (specs/007 FR-009)', () => {
    it('starts on, and turning it off is saved without touching other state', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().sound).toBe(true);
      const before = useAppStore.getState();
      useAppStore.getState().setSound(false);
      const after = useAppStore.getState();
      expect(after.sound).toBe(false);
      expect(after.view).toBe(before.view);
      expect(after.follow).toBe(before.follow);
      expect(saved().sound).toBe(false);
    });

    it('restores a saved choice on load', () => {
      localStorage.setItem(KEY, JSON.stringify({ sound: false }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().sound).toBe(false);
    });
  });

  describe('music (specs/027 FR-008, FR-009)', () => {
    it('starts on and is saved apart from the sound', () => {
      localStorage.clear();
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().music).toBe(true);
      useAppStore.getState().setMusic(false);
      expect(saved()).toMatchObject({ music: false, sound: true });
      useAppStore.getState().setSound(false);
      useAppStore.getState().setMusic(true);
      expect(saved()).toMatchObject({ music: true, sound: false });
    });

    it('starts off for a visitor who had turned the sound off before', () => {
      localStorage.setItem(KEY, JSON.stringify({ sound: false }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().music).toBe(false);
    });
  });

  describe('snow (specs/011 FR-026)', () => {
    it('starts on, and turning it off is saved', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().snow).toBe(true);
      useAppStore.getState().setSnow(false);
      expect(useAppStore.getState().snow).toBe(false);
      expect(saved().snow).toBe(false);
    });

    it('restores a saved choice on load', () => {
      localStorage.setItem(KEY, JSON.stringify({ snow: false }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().snow).toBe(false);
    });

    it('mirrors the rendering quality without persisting it', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setRenderQuality('low');
      expect(useAppStore.getState().renderQuality).toBe('low');
      expect(saved()).not.toHaveProperty('renderQuality');
    });
  });

  describe('basemap (specs/004)', () => {
    afterEach(() => {
      localStorage.clear();
    });

    it('starts on the night map', () => {
      expect(useAppStore.getState().basemap).toBe('night');
    });

    it('switches the basemap without touching view, follow, selection, panels or mode (FR-004)', () => {
      useAppStore.setState({
        view: '3d',
        follow: true,
        selectedStopIndex: 5,
        locationPanelOpen: false,
        areaStopIndex: 9,
        mode: 'preview',
      });
      const before = useAppStore.getState();
      useAppStore.getState().setBasemap('satellite');
      const after = useAppStore.getState();
      expect(after.basemap).toBe('satellite');
      for (const key of [
        'view',
        'preferredView',
        'follow',
        'selectedStopIndex',
        'locationPanelOpen',
        'areaStopIndex',
        'mode',
        'previewClock',
        'notices',
      ] as const) {
        expect(after[key]).toBe(before[key]);
      }
    });

    it('lets the last choice win when switched quickly', () => {
      for (const basemap of ['satellite', 'night', 'satellite'] as const) {
        useAppStore.getState().setBasemap(basemap);
      }
      expect(useAppStore.getState().basemap).toBe('satellite');
    });

    it('persists the basemap choice (FR-008)', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setBasemap('satellite');
      expect(saved().basemap).toBe('satellite');
      useAppStore.getState().setBasemap('night');
      expect(saved().basemap).toBe('night');
    });

    it('restores a saved satellite basemap when the route is ready (FR-008)', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '2d', follow: true, basemap: 'satellite' }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().basemap).toBe('satellite');
    });

    it('opens a first-time visitor on the satellite globe, following from behind (specs/007 FR-023)', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({
        basemap: 'satellite',
        view: '3d',
        follow: true,
        chase: true,
      });
    });

    it('opens a first-time visitor on the satellite 2D map when the globe cannot be shown', () => {
      useAppStore.setState({ webgl2Supported: false });
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({ basemap: 'satellite', view: '2d' });
    });

    it('keeps a returning visitor on the night map when no basemap was saved (004 FR-007)', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '2d', follow: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({ basemap: 'night', view: '2d', chase: false });
    });

    it('keeps the saved basemap when other preferences change', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setBasemap('satellite');
      useAppStore.getState().setFollow(false);
      useAppStore.getState().setArea(3);
      expect(saved().basemap).toBe('satellite');
    });

    it('still switches for this visit when storage is unavailable (FR-008)', () => {
      const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      try {
        expect(() => {
          useAppStore.getState().setBasemap('satellite');
        }).not.toThrow();
        expect(useAppStore.getState().basemap).toBe('satellite');
        expect(setItem).toHaveBeenCalled();
      } finally {
        setItem.mockRestore();
      }
    });
  });

  describe('"Behind Santa" chase view (specs/005)', () => {
    afterEach(() => {
      localStorage.clear();
    });

    it('starts off', () => {
      expect(useAppStore.getState().chase).toBe(false);
    });

    it('turns following on with it (FR-009)', () => {
      useAppStore.setState({ follow: false });
      useAppStore.getState().setChase(true);
      expect(useAppStore.getState()).toMatchObject({ chase: true, follow: true });
    });

    it('keeps following on when it is turned off', () => {
      useAppStore.getState().setChase(true);
      useAppStore.getState().setChase(false);
      expect(useAppStore.getState()).toMatchObject({ chase: false, follow: true });
    });

    it('is turned off when following is turned off (FR-011)', () => {
      useAppStore.getState().setChase(true);
      useAppStore.getState().setFollow(false);
      expect(useAppStore.getState().chase).toBe(false);
    });

    it('is left alone when following is turned on', () => {
      useAppStore.getState().setChase(true);
      useAppStore.getState().setFollow(true);
      expect(useAppStore.getState().chase).toBe(true);
    });

    it('survives view switches (Edge Cases)', () => {
      useAppStore.setState({ webgl2Supported: true });
      useAppStore.getState().setView('3d');
      useAppStore.getState().setChase(true);
      useAppStore.getState().setView('2d');
      useAppStore.getState().setView('3d');
      expect(useAppStore.getState().chase).toBe(true);
    });

    it('persists with the other preferences (FR-012)', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setChase(true);
      expect(saved()).toMatchObject({ follow: true, chase: true });
      useAppStore.getState().setFollow(false);
      expect(saved()).toMatchObject({ follow: false, chase: false });
    });

    it('is restored when the route is ready', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: true, chase: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().chase).toBe(true);
    });

    it('is not restored without following (chase implies following)', () => {
      localStorage.setItem(KEY, JSON.stringify({ view: '3d', follow: false, chase: true }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({ chase: false, follow: false });
    });
  });

  describe('preview mode (US5)', () => {
    const at = (t: number) => getJourneyState(route, 2026, t);
    const dep = () => departureUtc(route, 2026);

    it('does not start before the first trusted time is known (no device-clock fallback)', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState().startPreview()).toBe(false);
      expect(useAppStore.getState().mode).toBe('live');
    });

    it.each([
      ['in-flight', () => dep() + 3_600_000],
      ['at-stop', () => arrivalUtc(route, 2026, 10)],
    ])('refuses to start a preview while the live journey is %s (FR-025)', (_phase, time) => {
      useAppStore.setState({ route, snapshot: at(time()), snapshotNowUtc: time() });
      expect(useAppStore.getState().startPreview()).toBe(false);
      expect(useAppStore.getState().mode).toBe('live');
    });

    it.each([
      ['before departure', () => dep() - 86_400_000],
      ['after return', () => returnUtc(route, 2026) + 1000],
    ])('starts a preview %s, keeping view and follow', (_label, time) => {
      useAppStore.setState({
        route,
        snapshot: at(time()),
        snapshotNowUtc: time(),
        view: '3d',
        follow: false,
      });
      expect(useAppStore.getState().startPreview()).toBe(true);
      expect(useAppStore.getState()).toMatchObject({ mode: 'preview', view: '3d', follow: false });
    });

    it('returns to live mode when the preview is exited or ends', () => {
      useAppStore.setState({
        route,
        snapshot: at(dep() - 1000),
        snapshotNowUtc: dep() - 1000,
        view: '3d',
        follow: true,
      });
      useAppStore.getState().startPreview();
      useAppStore.getState().exitPreview();
      expect(useAppStore.getState()).toMatchObject({ mode: 'live', view: '3d', follow: true });
    });

    it('ends the preview with a notice when live departure arrives', () => {
      useAppStore.setState({ route, snapshot: at(dep() - 1000), snapshotNowUtc: dep() - 1000 });
      useAppStore.getState().startPreview();
      useAppStore.getState().endPreviewForLiveDeparture();
      expect(useAppStore.getState().mode).toBe('live');
      expect(useAppStore.getState().notices.map((n) => n.id)).toContain('preview-ended');
    });
  });

  describe('gift-bringer (specs/012)', () => {
    const jezisek = bringerRoute(route, 'jezisek');
    afterEach(() => {
      localStorage.clear();
    });

    it('flies Santa on a first visit', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({ bringer: 'santa', baseRoute: route, route });
    });

    it('restores a saved Ježíšek and flies his route', () => {
      localStorage.setItem(KEY, JSON.stringify({ bringer: 'jezisek' }));
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      expect(useAppStore.getState()).toMatchObject({ bringer: 'jezisek', baseRoute: route });
      expect(useAppStore.getState().route).toBe(jezisek);
    });

    it('switches the route, keeps the view and remembers the choice', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.setState({ view: '3d', follow: true, chase: true });
      useAppStore.getState().setBringer('jezisek');
      expect(useAppStore.getState()).toMatchObject({
        bringer: 'jezisek',
        route: jezisek,
        view: '3d',
        follow: true,
        chase: true,
      });
      expect(saved().bringer).toBe('jezisek');
      useAppStore.getState().setBringer('santa');
      expect(useAppStore.getState().route).toBe(route);
      expect(saved().bringer).toBe('santa');
    });

    it('does nothing when the choice is unchanged', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      const before = useAppStore.getState();
      useAppStore.getState().setBringer('santa');
      expect(useAppStore.getState()).toBe(before);
    });

    it("starts a preview over Ježíšek's night", () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      useAppStore.getState().setBringer('jezisek');
      const before = departureUtc(route, 2026) - 86_400_000;
      useAppStore.setState({
        snapshot: getJourneyState(jezisek, 2026, before),
        snapshotNowUtc: before,
      });
      expect(useAppStore.getState().startPreview()).toBe(true);
      // The preview plays at 60x from his departure: a few real milliseconds have passed.
      const now = useAppStore.getState().previewClock!.now();
      expect(now).toBeGreaterThanOrEqual(departureUtc(jezisek, 2026));
      expect(now).toBeLessThan(departureUtc(jezisek, 2026) + 60_000);
    });

    it('carries a running preview over to the same point of the other night', () => {
      useAppStore.getState().ready(route, DEFAULT_CONFIG);
      const before = departureUtc(route, 2026) - 86_400_000;
      useAppStore.setState({
        snapshot: getJourneyState(route, 2026, before),
        snapshotNowUtc: before,
      });
      useAppStore.getState().startPreview();
      const santaClock = useAppStore.getState().previewClock!;
      santaClock.setSpeed(600);
      santaClock.pause();
      const elapsed = santaClock.now() - departureUtc(route, 2026);
      useAppStore.getState().setBringer('jezisek');
      const clock = useAppStore.getState().previewClock!;
      expect(clock).not.toBe(santaClock);
      expect(useAppStore.getState().mode).toBe('preview');
      expect(clock.now()).toBe(departureUtc(jezisek, 2026) + elapsed);
      expect(clock.speed).toBe(600);
      expect(clock.status).toBe('paused');
    });
  });
});

describe('automatic landmark tiles (specs/022)', () => {
  const state = () => useAppStore.getState();

  it('opens and changes automatic tiles', () => {
    state().showAutoLandmark('colosseum');
    expect(state()).toMatchObject({ selectedLandmark: 'colosseum', landmarkOrigin: 'auto' });
    state().showAutoLandmark('eiffel-tower');
    expect(state()).toMatchObject({ selectedLandmark: 'eiffel-tower', landmarkOrigin: 'auto' });
    state().showAutoLandmark(null);
    expect(state().selectedLandmark).toBeNull();
  });

  it.each([
    [
      'a stop',
      () => {
        state().selectStop(0);
      },
      { selectedStopIndex: 0 },
    ],
    [
      'a stand',
      () => {
        state().selectStand(1);
      },
      { selectedStandIndex: 1 },
    ],
    [
      'My location',
      () => {
        state().setLocationPanelOpen(true);
      },
      { locationPanelOpen: true },
    ],
    [
      'a landmark',
      () => {
        state().selectLandmark('colosseum');
      },
      { selectedLandmark: 'colosseum' },
    ],
  ] as const)('never replaces or closes %s the visitor opened (FR-010)', (_, open, expected) => {
    open();
    state().showAutoLandmark('eiffel-tower');
    expect(state()).toMatchObject(expected);
    expect(state().selectedLandmark).not.toBe('eiffel-tower');
    state().showAutoLandmark(null);
    state().setAutoLandmarks(false);
    expect(state()).toMatchObject(expected);
  });

  it("becomes the visitor's when they choose its landmark (FR-012)", () => {
    state().showAutoLandmark('colosseum');
    state().selectLandmark('colosseum');
    expect(state().landmarkOrigin).toBe('kept');
    state().selectLandmark('colosseum');
    expect(state().landmarkOrigin).toBe('kept');
    state().showAutoLandmark('eiffel-tower');
    expect(state().selectedLandmark).toBe('colosseum');
    state().selectLandmark('eiffel-tower');
    expect(state().landmarkOrigin).toBe('visitor');
  });

  it('switching it off closes an automatic tile and is remembered (FR-008, FR-009)', () => {
    localStorage.clear();
    state().showAutoLandmark('colosseum');
    state().setAutoLandmarks(false);
    expect(state()).toMatchObject({ autoLandmarks: false, selectedLandmark: null });
    expect(saved().autoLandmarks).toBe(false);
    state().ready(route, DEFAULT_CONFIG);
    expect(state().autoLandmarks).toBe(false);
  });
});
