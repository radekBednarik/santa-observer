import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFlyoverIndex, parsePlaces } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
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
});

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
