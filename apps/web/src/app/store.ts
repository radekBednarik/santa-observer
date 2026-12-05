// Application UI state (plan.md, data-model.md). Journey state itself is derived each frame by
// the ticker; the store only holds a 1 Hz snapshot for panels.
import { create } from 'zustand';
import type { JourneyState, Route } from '@santa/core';
import type { AppConfig } from '../services/config.ts';

export type Mode = 'live' | 'preview';
export type View = '2d' | '3d';
export type LoadStatus = 'loading' | 'ready' | 'error';
export type LoadError = 'invalid' | 'unavailable';

export interface Notice {
  /** Stable id: pushing the same id again replaces the notice instead of stacking it. */
  id: string;
  message: string;
}

export interface AppState {
  status: LoadStatus;
  loadError: LoadError | null;
  route: Route | null;
  config: AppConfig | null;
  mode: Mode;
  view: View;
  follow: boolean;
  selectedStopIndex: number | null;
  areaStopIndex: number | null;
  notices: Notice[];
  /** null until detected. */
  webgl2Supported: boolean | null;
  /** Journey state, refreshed at most once per second for panels. */
  snapshot: JourneyState | null;
  /** The instant `snapshot` was computed for (UTC ms), e.g. for countdowns. */
  snapshotNowUtc: number | null;

  ready(route: Route, config: AppConfig): void;
  fail(reason: LoadError): void;
  setView(view: View): void;
  setFollow(follow: boolean): void;
  selectStop(index: number | null): void;
  setArea(index: number | null): void;
  setWebgl2Supported(supported: boolean): void;
  setSnapshot(snapshot: JourneyState, nowUtc: number): void;
  pushNotice(notice: Notice): void;
  dismissNotice(id: string): void;
}

export const initialAppState = {
  status: 'loading',
  loadError: null,
  route: null,
  config: null,
  mode: 'live',
  view: '2d',
  follow: true,
  selectedStopIndex: null,
  areaStopIndex: null,
  notices: [],
  webgl2Supported: null,
  snapshot: null,
  snapshotNowUtc: null,
} satisfies Partial<AppState>;

export const useAppStore = create<AppState>()((set, get) => ({
  ...initialAppState,
  ready: (route, config) => {
    set({ status: 'ready', loadError: null, route, config });
  },
  fail: (reason) => {
    set({ status: 'error', loadError: reason });
  },
  setView: (view) => {
    // data-model.md: 3D is never selected when the device cannot show it.
    set({ view: get().webgl2Supported === false ? '2d' : view });
  },
  setFollow: (follow) => {
    set({ follow });
  },
  selectStop: (selectedStopIndex) => {
    set({ selectedStopIndex });
  },
  setArea: (areaStopIndex) => {
    set({ areaStopIndex });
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
