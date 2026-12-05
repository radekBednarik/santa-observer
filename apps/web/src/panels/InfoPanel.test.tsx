import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  departFromStopUtc,
  departureUtc,
  getJourneyState,
  parseRoute,
  returnUtc,
} from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { InfoPanel } from './InfoPanel.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const show = (t: number) => {
  useAppStore.setState({ route, snapshot: getJourneyState(route, Y, t), snapshotNowUtc: t });
  render(<InfoPanel />);
};

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('InfoPanel', () => {
  it('shows the next stop, countdown, stop count and gifts while in flight', () => {
    const t = departFromStopUtc(route, Y, 100) + 1000;
    show(t);
    const next = route.stops[101]!;
    expect(screen.getByRole('heading').textContent).toBe(`In flight to ${next.name}`);
    expect(screen.getByTestId('info-next-stop').textContent).toBe(`${next.name}, ${next.country}`);
    const remaining = Math.floor((arrivalUtc(route, Y, 101) - t) / 1000);
    const [h, m, s] = screen.getByTestId('info-countdown').textContent.split(':').map(Number);
    expect(h! * 3600 + m! * 60 + s!).toBe(remaining);
    expect(screen.getByTestId('info-stops').textContent).toBe(
      `101 / ${String(route.stops.length)}`,
    );
    const gifts = route.stops.slice(0, 101).reduce((sum, stop) => sum + stop.gifts, 0);
    expect(Number(screen.getByTestId('info-gifts').textContent.replace(/\D/g, ''))).toBe(gifts);
  });

  it('names the current town while Santa is delivering there', () => {
    show(arrivalUtc(route, Y, 42));
    expect(screen.getByRole('heading').textContent).toBe(
      `Delivering gifts in ${route.stops[42]!.name}`,
    );
  });

  it('heads home after the last stop', () => {
    show(departFromStopUtc(route, Y, route.stops.length - 1) + 1000);
    expect(screen.getByRole('heading').textContent).toBe('Flying home to the North Pole');
    expect(screen.getByTestId('info-next-stop').textContent).toBe('North Pole');
  });

  it('shows the final totals without a countdown once Santa is home', () => {
    show(returnUtc(route, Y) + 1000);
    expect(screen.getByRole('heading').textContent).toBe('Santa is back home at the North Pole');
    expect(screen.queryByTestId('info-countdown')).toBeNull();
    expect(screen.getByTestId('info-stops').textContent).toBe(
      `${String(route.stops.length)} / ${String(route.stops.length)}`,
    );
  });

  it('counts down to departure (not the first arrival) before Santa leaves', () => {
    const t = departureUtc(route, Y) - 3_661_000; // 1 h 1 min 1 s before departure
    show(t);
    expect(screen.getByRole('heading').textContent).toBe(
      'Santa is getting ready at the North Pole',
    );
    expect(screen.getByText('Departs in')).toBeTruthy();
    expect(screen.getByTestId('info-countdown').textContent).toBe('01:01:01');
  });

  it('shows the flight home as next while delivering at the last stop', () => {
    show(arrivalUtc(route, Y, route.stops.length - 1));
    expect(screen.getByRole('heading').textContent).toBe(
      `Delivering gifts in ${route.stops.at(-1)!.name}`,
    );
    expect(screen.getByTestId('info-next-stop').textContent).toBe('North Pole');
  });

  it('renders nothing before the first snapshot', () => {
    useAppStore.setState({ route });
    const { container } = render(<InfoPanel />);
    expect(container.textContent).toBe('');
  });
});
