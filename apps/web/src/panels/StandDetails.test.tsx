import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { parseRoute, refreshmentTimes } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { formatLocalTime } from './format.ts';
import { StandDetails } from './StandDetails.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const times = refreshmentTimes(route, Y);
const pitIndex = route.refreshments!.findIndex((r) => r.kind === 'pit-stop');
const dropIndex = route.refreshments!.findIndex((r) => r.kind === 'air-drop');
const pit = route.refreshments![pitIndex]!;

function show(index: number, now: number, bringer: 'santa' | 'jezisek' = 'santa') {
  useAppStore.setState({ route, bringer, snapshotNowUtc: now, selectedStandIndex: index });
  render(<StandDetails />);
}

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('StandDetails (specs/016 FR-012)', () => {
  it('shows an upcoming stand with its name, country and time', () => {
    const t = times[pitIndex]!;
    show(pitIndex, t.startUtc - 1000);
    expect(screen.getByRole('heading').textContent).toBe(`${pit.names!.santa}, ${pit.country!}`);
    expect(screen.getByTestId('stand-time').textContent).toBe(formatLocalTime(t.startUtc));
    expect(screen.getByTestId('stand-status').textContent).toBe('Upcoming');
    expect(screen.getByTestId('stand-kind').textContent).toContain('eggnog');
  });

  it('uses the angel name and cocoa for Ježíšek, visited after the stop', () => {
    show(pitIndex, times[pitIndex]!.endUtc, 'jezisek');
    expect(screen.getByRole('heading').textContent).toContain(pit.names!.jezisek);
    expect(screen.getByTestId('stand-status').textContent).toBe('Visited');
    expect(screen.getByTestId('stand-kind').textContent).toContain('hot cocoa');
  });

  it('shows nothing for an air drop and closes via the button', () => {
    show(dropIndex, times[0]!.startUtc);
    expect(screen.queryByTestId('stand-details')).toBeNull();
    cleanup();
    show(pitIndex, times[0]!.startUtc);
    fireEvent.click(screen.getByRole('button', { name: /close stand details/i }));
    expect(useAppStore.getState().selectedStandIndex).toBeNull();
  });

  it('is one card at a time with stop details and My location', () => {
    const store = useAppStore.getState();
    store.selectStop(4);
    store.selectStand(pitIndex);
    expect(useAppStore.getState().selectedStopIndex).toBeNull();
    useAppStore.getState().selectStop(5);
    expect(useAppStore.getState().selectedStandIndex).toBeNull();
    useAppStore.getState().selectStand(pitIndex);
    useAppStore.getState().setLocationPanelOpen(true);
    expect(useAppStore.getState().selectedStandIndex).toBeNull();
  });
});
