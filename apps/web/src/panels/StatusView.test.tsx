import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { departureUtc, getJourneyState, parseRoute } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { StatusView } from './StatusView.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('StatusView', () => {
  it('is never blank: explains the missing map and shows the journey status', () => {
    const snapshot = getJourneyState(route, 2026, departureUtc(route, 2026) - 1);
    useAppStore.setState({
      route,
      config: DEFAULT_CONFIG,
      snapshot,
      snapshotNowUtc: departureUtc(route, 2026) - 1,
    });
    render(<StatusView />);
    expect(screen.getByRole('note').textContent).toMatch(/can't display the map/i);
    // The phase panels (here the countdown) carry the journey status; no duplicate summary.
    expect(screen.getByTestId('countdown')).toBeTruthy();
    expect(screen.queryByTestId('status-summary')).toBeNull();
    expect(screen.getByTestId('my-location-open')).toBeTruthy();
  });
});

/** Stand-in for the browser's AudioContext: only its presence is checked. */
function FakeAudioContext() {
  return undefined;
}

describe('StatusView sound (specs/007 FR-009)', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('offers the sleigh-bells switch when no map can be shown', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    render(<StatusView />);
    const button = screen.getByRole('button', { name: 'Bells and effects' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(useAppStore.getState().sound).toBe(false);
  });
});
