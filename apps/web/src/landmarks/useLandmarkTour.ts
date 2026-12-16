// Opens landmark tiles by themselves while the visitor follows the gift-bringer on the globe
// (specs/022 US1): twice a second it tells the tour what is in view and what is open, and does what
// the tour decides.
import { useEffect } from 'react';
import type { Map as MaplibreMap } from 'maplibre-gl';
import type { PlaceData } from '@santa/core';
import { useAppStore, type AppState } from '../app/store.ts';
import { createLandmarkTour, type LandmarkInView, type TourInput } from './landmarkTour.ts';
import { landmarksInView, type Box } from './landmarkView.ts';
import { isPhoneLayout } from './phoneLayout.ts';

const STEP_MS = 500;
/** Faster previews cross a landmark in about a second: tiles would only flash (FR-016). */
const MAX_PREVIEW_SPEED = 60;

/** Everything drawn over the map that can hide a landmark. */
const OVERLAYS = [
  '.info-panel',
  '.preview-banner',
  '.my-location',
  '.notice',
  '.compass-button',
  '.follow-controls button',
  '.view-toggle',
  '.landmark-card',
  '.maplibregl-ctrl-attrib',
].join(',');

/**
 * Where an automatic tile opens (`.landmark-card.auto` in app.css), counted as covered also while it
 * is closed: a landmark under it would open it, be covered by it and close it, for ever.
 */
function tilePlace(size: { width: number; height: number }): Box {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const right = size.width - rem;
  const top = 4.5 * rem;
  return {
    left: right - Math.min(20 * rem, size.width - 27.5 * rem),
    top,
    right,
    bottom: Math.max(top, Math.min(top + 28 * rem, size.height - 15.5 * rem)),
  };
}

export function readLandmarksInView(
  map: MaplibreMap,
  container: HTMLElement,
  landmarks: PlaceData['landmarks'],
): LandmarkInView[] {
  const from = useAppStore.getState().snapshot?.position;
  if (!from) return [];
  const view = container.getBoundingClientRect();
  const obstacles = [...document.querySelectorAll(OVERLAYS)].map((element): Box => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left - view.left,
      top: box.top - view.top,
      right: box.right - view.left,
      bottom: box.bottom - view.top,
    };
  });
  return landmarksInView({
    map: {
      getZoom: () => map.getZoom(),
      project: (at) => map.project(at),
      unproject: (point) => map.unproject(point),
    },
    size: view,
    landmarks,
    obstacles: [...obstacles, tilePlace(view)],
    from,
  });
}

/** The visitor is watching the flight on the globe and wants the tiles (FR-001, FR-015, FR-016). */
export function tourActive(s: AppState, phone: boolean): boolean {
  const phase = s.snapshot?.phase;
  return (
    s.autoLandmarks &&
    s.view === '3d' &&
    s.follow &&
    !phone &&
    (phase === 'in-flight' || phase === 'at-stop') &&
    (s.previewClock?.speed ?? 1) <= MAX_PREVIEW_SPEED
  );
}

function holdNow(): TourInput['hold'] {
  if (document.hidden || document.querySelector('dialog[open]')) return 'blocked';
  const reading = document.querySelector('.landmark-card')?.matches(':hover, :focus-within');
  return reading ? 'reading' : 'none';
}

export function useLandmarkTour(
  map: MaplibreMap | null,
  container: { readonly current: HTMLElement | null },
): void {
  const places = useAppStore((s) => s.places);
  useEffect(() => {
    if (!map || places === 'loading' || places === 'failed') return;
    const tour = createLandmarkTour();
    const step = () => {
      const element = container.current;
      if (!element) return;
      const s = useAppStore.getState();
      const active = tourActive(s, isPhoneLayout());
      const show = tour.step({
        nowMs: performance.now(),
        active,
        hold: holdNow(),
        inView: active ? readLandmarksInView(map, element, places.data.landmarks) : [],
        open: {
          landmark: s.selectedLandmark,
          origin: s.landmarkOrigin,
          other:
            s.selectedStopIndex !== null || s.selectedStandIndex !== null || s.locationPanelOpen,
        },
      });
      if (show !== undefined) s.showAutoLandmark(show);
    };
    const timer = window.setInterval(step, STEP_MS);
    return () => {
      window.clearInterval(timer);
      // Nothing would close it any more.
      useAppStore.getState().showAutoLandmark(null);
    };
  }, [map, container, places]);
}
