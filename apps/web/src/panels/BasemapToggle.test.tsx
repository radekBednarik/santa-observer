import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { initialAppState, useAppStore } from '../app/store.ts';
import { BasemapToggle } from './BasemapToggle.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
});

describe('BasemapToggle (specs/004)', () => {
  it('offers Night map and Satellite in a labelled group, night pressed by default (FR-002)', () => {
    render(<BasemapToggle />);
    expect(screen.getByRole('group', { name: 'Basemap' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Night map' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Satellite' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('switches the basemap in one click and shows which one is active (FR-001, SC-001)', () => {
    render(<BasemapToggle />);
    fireEvent.click(screen.getByTestId('basemap-satellite'));
    expect(useAppStore.getState().basemap).toBe('satellite');
    expect(screen.getByTestId('basemap-satellite').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('basemap-night').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByTestId('basemap-night'));
    expect(useAppStore.getState().basemap).toBe('night');
  });
});
