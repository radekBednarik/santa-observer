import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { arrivalUtc, getJourneyState, parseRoute } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { formatLocalTime } from './format.ts';
import { StopDetails } from './StopDetails.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const now = arrivalUtc(route, Y, 150);

function show(selected: number) {
  useAppStore.setState({
    route,
    snapshot: getJourneyState(route, Y, now),
    snapshotNowUtc: now,
    selectedStopIndex: selected,
  });
  render(<StopDetails />);
}

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('StopDetails', () => {
  it('shows an upcoming stop with its local arrival time and gifts', () => {
    const stop = route.stops[200]!;
    show(200);
    expect(screen.getByRole('heading').textContent).toBe(`${stop.name}, ${stop.country}`);
    expect(screen.getByTestId('stop-arrival').textContent).toBe(
      formatLocalTime(arrivalUtc(route, Y, 200)),
    );
    expect(Number(screen.getByTestId('stop-gifts').textContent.replace(/\D/g, ''))).toBe(
      stop.gifts,
    );
    expect(screen.getByTestId('stop-status').textContent).toBe('Upcoming');
    expect(screen.getByText('Santa arrives at')).toBeTruthy();
  });

  it('marks a stop Santa has already reached as visited', () => {
    show(150); // exactly at its arrival instant
    expect(screen.getByTestId('stop-status').textContent).toBe('Visited');
    expect(screen.getByText('Santa visited at')).toBeTruthy();
  });

  it('closes via the close button', () => {
    show(10);
    fireEvent.click(screen.getByRole('button', { name: /close stop details/i }));
    expect(useAppStore.getState().selectedStopIndex).toBeNull();
  });

  it('closes on Escape', () => {
    show(10);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useAppStore.getState().selectedStopIndex).toBeNull();
  });

  it('stays open when Escape closes a dialog above it (the guide, About)', () => {
    show(10);
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    try {
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(useAppStore.getState().selectedStopIndex).toBe(10);
    } finally {
      dialog.remove();
    }
  });

  it('renders nothing when no stop is selected', () => {
    useAppStore.setState({ route, snapshot: getJourneyState(route, Y, now), snapshotNowUtc: now });
    const { container } = render(<StopDetails />);
    expect(container.textContent).toBe('');
  });
});
