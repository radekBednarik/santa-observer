// Load the place data once the app is ready, so the first map view is not delayed
// (specs/020 research R4, SC-006). A failure hides the feature quietly (FR-017).
import { useEffect } from 'react';
import { createFlyoverIndex } from '@santa/core';
import { loadPlaces } from '@santa/route-data';
import { useAppStore } from '../app/store.ts';
import { preloadLandmarkPhotos } from './useLandmarkPhotos.ts';

export function usePlaces(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || useAppStore.getState().places !== 'loading') return;
    let cancelled = false;
    loadPlaces()
      .then((data) => {
        if (cancelled) return;
        useAppStore.getState().setPlaces({ data, index: createFlyoverIndex(data) });
        // Landmarks are tappable from now on: have their photos ready (specs/021 research R6).
        void preloadLandmarkPhotos();
      })
      .catch((error: unknown) => {
        console.warn('Place names unavailable:', error);
        if (!cancelled) useAppStore.getState().setPlaces('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
}
