import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseLandmarkPhotos } from '@santa/core';
import {
  preloadLandmarkPhotos,
  resetLandmarkPhotos,
  useLandmarkPhotos,
} from './useLandmarkPhotos.ts';

const landmarkPhotos = parseLandmarkPhotos({
  version: 1,
  photos: [
    {
      landmark: 'milford-sound',
      author: 'Jane Doe',
      licence: 'CC0',
      licenceTag: 'Cc-zero',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Milford.jpg',
      alt: 'Mitre Peak above the still fjord',
      width: 640,
      height: 427,
    },
  ],
  none: [{ landmark: 'mount-erebus', reason: 'None found.' }],
});
const module = {
  landmarkPhotos,
  photoUrl: (id: string) => (id === 'milford-sound' ? '/assets/milford-sound-abc.webp' : undefined),
};

afterEach(() => {
  resetLandmarkPhotos();
  vi.restoreAllMocks();
});

describe('useLandmarkPhotos (specs/021 research R5)', () => {
  it('loads once and maps each pictured landmark to its record and URL', async () => {
    const loader = vi.fn(() => Promise.resolve(module));
    resetLandmarkPhotos(loader);
    const { result } = renderHook(() => useLandmarkPhotos());
    expect(result.current).toBe('loading');
    await act(() => preloadLandmarkPhotos());
    const index = result.current;
    if (typeof index === 'string') throw new Error('not loaded');
    expect(index.get('milford-sound')?.url).toBe('/assets/milford-sound-abc.webp');
    expect(index.get('milford-sound')?.photo.author).toBe('Jane Doe');
    expect(index.has('mount-erebus')).toBe(false);
    renderHook(() => useLandmarkPhotos());
    await preloadLandmarkPhotos();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('reports failed without throwing when the chunk cannot load', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resetLandmarkPhotos(() => Promise.reject(new Error('offline')));
    const { result } = renderHook(() => useLandmarkPhotos());
    await act(() => preloadLandmarkPhotos());
    expect(result.current).toBe('failed');
  });
});
