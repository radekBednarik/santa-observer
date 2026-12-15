// Landmark photos, loaded on demand (specs/021 research R5): the credits and the URL map live in
// their own chunk, imported the first time the place data arrives or a card or About asks.
// A failed import hides the photos quietly (FR-006).
import { useEffect, useSyncExternalStore } from 'react';
import type { LandmarkPhoto, LandmarkPhotoData } from '@santa/core';

export interface PhotoEntry {
  readonly photo: LandmarkPhoto;
  readonly url: string;
}
export type LandmarkPhotoIndex = ReadonlyMap<string, PhotoEntry>;
export type LandmarkPhotosState = 'loading' | 'failed' | LandmarkPhotoIndex;

interface PhotoModule {
  readonly landmarkPhotos: LandmarkPhotoData;
  photoUrl(landmark: string): string | undefined;
}
type Loader = () => Promise<PhotoModule>;

const defaultLoader: Loader = () => import('@santa/route-data/photos');
let loader: Loader = defaultLoader;
let state: LandmarkPhotosState = 'loading';
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();

function set(next: LandmarkPhotosState): void {
  state = next;
  for (const listener of listeners) listener();
}

function indexOf(module: PhotoModule): LandmarkPhotoIndex {
  const index = new Map<string, PhotoEntry>();
  for (const photo of module.landmarkPhotos.photos) {
    const url = module.photoUrl(photo.landmark);
    if (url !== undefined) index.set(photo.landmark, { photo, url });
  }
  return index;
}

/** Start loading the photo credits (once); later calls reuse the same load. */
export function preloadLandmarkPhotos(): Promise<void> {
  pending ??= loader().then(
    (module) => {
      set(indexOf(module));
    },
    (error: unknown) => {
      console.warn('Landmark photos unavailable:', error);
      set('failed');
    },
  );
  return pending;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => state;

/** The photo index once loaded; starts the load if nothing has yet. */
export function useLandmarkPhotos(): LandmarkPhotosState {
  useEffect(() => {
    void preloadLandmarkPhotos();
  }, []);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Tests only: replace the loader and forget any earlier load. */
export function resetLandmarkPhotos(next: Loader = defaultLoader): void {
  loader = next;
  pending = undefined;
  state = 'loading';
}
