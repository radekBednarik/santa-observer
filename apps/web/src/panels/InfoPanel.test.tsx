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
  refreshmentTimes,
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
    // Stop gifts so far plus gifts dropped in flight over land (specs/007).
    const gifts = getJourneyState(route, Y, t).giftsDelivered;
    expect(gifts).toBeGreaterThan(route.stops.slice(0, 101).reduce((sum, s) => sum + s.gifts, 0));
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

  it('stays out of the way before departure and after return (Countdown/Summary cover those)', () => {
    show(departureUtc(route, Y) - 60_000);
    expect(screen.queryByTestId('info-panel')).toBeNull();
    cleanup();
    show(returnUtc(route, Y) + 1000);
    expect(screen.queryByTestId('info-panel')).toBeNull();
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

describe('InfoPanel refreshments (specs/016)', () => {
  const times = refreshmentTimes(route, Y);
  const pitIndex = route.refreshments!.findIndex((r) => r.kind === 'pit-stop');
  const dropIndex = route.refreshments!.findIndex((r) => r.kind === 'air-drop');
  const pit = route.refreshments![pitIndex]!;

  it('says where Santa refreshes during a pit stop', () => {
    show(times[pitIndex]!.startUtc + 30_000);
    expect(screen.getByTestId('info-refreshment').textContent).toBe(
      `Refreshing at ${pit.names!.santa}, ${pit.country!}`,
    );
  });

  it('names an air drop by its drink, for Ježíšek too', () => {
    show(times[dropIndex]!.startUtc + 30_000);
    expect(screen.getByTestId('info-refreshment').textContent).toBe('Eggnog air drop');
    cleanup();
    useAppStore.setState({ bringer: 'jezisek' });
    show(times[dropIndex]!.startUtc + 30_000);
    expect(screen.getByTestId('info-refreshment').textContent).toBe('Hot cocoa air drop');
    expect(screen.getByText('Mugs of hot cocoa')).toBeTruthy();
  });

  it('shows the next refreshment with a countdown and the mug count', () => {
    const t = times[1]!.startUtc - 65_000;
    show(t);
    expect(screen.getByTestId('info-next-refreshment').textContent).toContain(
      route.refreshments![1]!.kind === 'pit-stop' ? 'Pit stop at' : 'Air drop',
    );
    expect(screen.getByTestId('info-next-refreshment-countdown').textContent).toBe('00:01:05');
    expect(screen.getByTestId('info-mugs').textContent).toBe('1');
    expect(screen.getByText('Mugs of eggnog')).toBeTruthy();
  });

  it('hides the next refreshment when none is left', () => {
    show(times.at(-1)!.endUtc + 1000);
    expect(screen.queryByTestId('info-next-refreshment')).toBeNull();
    expect(screen.getByTestId('info-mugs').textContent).toBe(String(times.length));
  });
});
