import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFlyoverIndex, parseLandmarkPhotos, parsePlaces } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { preloadLandmarkPhotos, resetLandmarkPhotos } from '../geo/useLandmarkPhotos.ts';
import { LandmarkCard } from './LandmarkCard.tsx';

const data = parsePlaces(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/places.json'),
      'utf8',
    ),
  ),
);
const places = { data, index: createFlyoverIndex(data) };
const giza = data.landmarks.find((l) => l.id === 'pyramids-giza');

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
  resetLandmarkPhotos();
});

function photoRecord(landmark: string, author: string, licence: 'CC0' | 'Public domain') {
  return {
    landmark,
    author,
    licence,
    licenceTag: licence === 'CC0' ? 'Cc-zero' : 'PD-self',
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${landmark}.jpg`,
    alt: `A daylight view of ${landmark}`,
    width: 640,
    height: 427,
  };
}

const landmarkPhotos = parseLandmarkPhotos({
  version: 1,
  photos: [
    photoRecord('pyramids-giza', 'Jane Doe', 'CC0'),
    photoRecord('eiffel-tower', 'U.S. Army', 'Public domain'),
  ],
  none: [{ landmark: 'colosseum', reason: 'None found.' }],
});
const photoUrl = (id: string) =>
  landmarkPhotos.photos.some((p) => p.landmark === id) ? `/assets/${id}-hash.webp` : undefined;

/** Photos loaded (or, with `never`, still loading) before the card renders. */
async function withPhotos(mode: 'loaded' | 'never' | 'failed' = 'loaded') {
  resetLandmarkPhotos(() =>
    mode === 'loaded'
      ? Promise.resolve({ landmarkPhotos, photoUrl })
      : mode === 'failed'
        ? Promise.reject(new Error('offline'))
        : new Promise(() => undefined),
  );
  if (mode !== 'never') await preloadLandmarkPhotos();
}

describe('LandmarkCard (specs/020 FR-010, FR-016)', () => {
  it('shows the name, country and fact of the selected landmark as a dialog', () => {
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    const card = screen.getByRole('dialog', { name: 'Landmark: Pyramids of Giza' });
    expect(card.dataset.testid).toBe('landmark-card');
    expect(screen.getByRole('heading').textContent).toBe('Pyramids of Giza');
    expect(screen.getByTestId('landmark-country').textContent).toBe('Egypt');
    expect(screen.getByTestId('landmark-fact').textContent).toBe(giza?.fact);
  });

  it('moves focus to its close button, which closes it', () => {
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    const close = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    expect(useAppStore.getState().selectedLandmark).toBe(null);
  });

  it('closes on Escape, but not while a modal dialog is open on top', () => {
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    const modal = document.createElement('dialog');
    modal.setAttribute('open', '');
    document.body.append(modal);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useAppStore.getState().selectedLandmark).toBe('pyramids-giza');
    modal.remove();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useAppStore.getState().selectedLandmark).toBe(null);
  });

  it('does not touch following (FR-010)', () => {
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza', follow: true });
    render(<LandmarkCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useAppStore.getState().follow).toBe(true);
  });

  it('renders nothing without a selection, without data or for an unknown id', () => {
    render(<LandmarkCard />);
    expect(screen.queryByTestId('landmark-card')).toBeNull();
    useAppStore.setState({ selectedLandmark: 'pyramids-giza', places: 'failed' });
    expect(screen.queryByTestId('landmark-card')).toBeNull();
    useAppStore.setState({ selectedLandmark: 'atlantis', places });
    expect(screen.queryByTestId('landmark-card')).toBeNull();
  });
});

describe('LandmarkCard photo (specs/021)', () => {
  it('shows the photo as a 640 x 427 banner above the name (FR-003, FR-008)', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    const figure = screen.getByTestId('landmark-photo');
    const img = screen.getByRole('img', { name: 'A daylight view of pyramids-giza' });
    expect(figure.contains(img)).toBe(true);
    expect(img.getAttribute('src')).toBe('/assets/pyramids-giza-hash.webp');
    expect(img.getAttribute('width')).toBe('640');
    expect(img.getAttribute('height')).toBe('427');
    expect(img.getAttribute('fetchpriority')).toBe('high');
    const heading = screen.getByRole('heading');
    expect(figure.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is not interactive (FR-010)', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza', follow: true });
    render(<LandmarkCard />);
    const img = screen.getByRole('img');
    expect(img.getAttribute('tabindex')).toBeNull();
    fireEvent.click(img);
    expect(useAppStore.getState().selectedLandmark).toBe('pyramids-giza');
    expect(useAppStore.getState().follow).toBe(true);
  });

  it('shows only the photo of the landmark now selected', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    act(() => {
      useAppStore.setState({ selectedLandmark: 'eiffel-tower' });
    });
    const imgs = screen.getAllByRole('img');
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['/assets/eiffel-tower-hash.webp']);
  });

  it('credits the photo under it, linking to its source in a new tab (FR-007)', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'eiffel-tower' });
    render(<LandmarkCard />);
    const credit = screen.getByTestId('landmark-photo-credit');
    expect(credit.textContent).toBe('Photo: U.S. Army · Public domain (opens in a new tab)');
    expect(credit.getAttribute('href')).toBe(
      'https://commons.wikimedia.org/wiki/File:eiffel-tower.jpg',
    );
    expect(credit.getAttribute('target')).toBe('_blank');
    expect(credit.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByTestId('landmark-photo').contains(credit)).toBe(true);
  });

  it('reserves an empty 3:2 frame while the photos are still loading (FR-004)', async () => {
    await withPhotos('never');
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    expect(screen.getByTestId('landmark-photo-pending')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByTestId('landmark-photo-credit')).toBeNull();
    expect(screen.getByRole('heading').textContent).toBe('Pyramids of Giza');
  });

  it('drops the frame once loaded when the landmark has no photo (FR-006)', async () => {
    resetLandmarkPhotos(() => Promise.resolve({ landmarkPhotos, photoUrl }));
    useAppStore.setState({ places, selectedLandmark: 'colosseum' });
    render(<LandmarkCard />);
    expect(screen.getByTestId('landmark-photo-pending')).toBeTruthy();
    await act(() => preloadLandmarkPhotos());
    expect(screen.queryByTestId('landmark-photo-pending')).toBeNull();
    expect(screen.queryByTestId('landmark-photo')).toBeNull();
  });

  it('shows the card as before when the photos cannot load (FR-006)', async () => {
    const warn = console.warn;
    console.warn = () => undefined;
    await withPhotos('failed');
    console.warn = warn;
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    expect(screen.queryByTestId('landmark-photo')).toBeNull();
    expect(screen.queryByTestId('landmark-photo-pending')).toBeNull();
    expect(screen.getByTestId('landmark-card').classList.contains('has-photo')).toBe(false);
  });

  it('removes the photo and its credit when the image fails, for that landmark only', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByTestId('landmark-photo')).toBeNull();
    expect(screen.queryByTestId('landmark-photo-credit')).toBeNull();
    expect(screen.getByTestId('landmark-fact').textContent).toBe(giza?.fact);
    act(() => {
      useAppStore.setState({ selectedLandmark: 'eiffel-tower' });
    });
    expect(screen.getByTestId('landmark-photo')).toBeTruthy();
  });

  it('marks the card so the close button stays visible over the photo (FR-014)', async () => {
    await withPhotos();
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza' });
    render(<LandmarkCard />);
    expect(screen.getByTestId('landmark-card').classList.contains('has-photo')).toBe(true);
  });
});

describe('a landmark card that opened by itself (specs/022)', () => {
  const show = (landmarkOrigin: 'auto' | 'kept' | 'visitor') => {
    useAppStore.setState({ places, selectedLandmark: 'pyramids-giza', landmarkOrigin });
  };

  it('is a region that leaves the focus where it is (FR-013)', () => {
    render(
      <>
        <button type="button">elsewhere</button>
        <LandmarkCard />
      </>,
    );
    screen.getByText('elsewhere').focus();
    act(() => {
      show('auto');
    });
    const card = screen.getByRole('region', { name: 'Landmark: Pyramids of Giza' });
    expect(card.dataset.origin).toBe('auto');
    expect(card.classList.contains('auto')).toBe(true);
    expect(document.activeElement).toBe(screen.getByText('elsewhere'));
  });

  it('closes with × and Escape (FR-013)', () => {
    show('auto');
    render(<LandmarkCard />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useAppStore.getState().selectedLandmark).toBeNull();
    act(() => {
      show('auto');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useAppStore.getState().selectedLandmark).toBeNull();
  });

  it('becomes a dialog in the same place once the visitor keeps it (FR-012)', () => {
    show('auto');
    render(<LandmarkCard />);
    act(() => {
      show('kept');
    });
    expect(screen.getByRole('dialog').classList.contains('auto')).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    act(() => {
      show('visitor');
    });
    expect(screen.getByRole('dialog').classList.contains('auto')).toBe(false);
  });
});
