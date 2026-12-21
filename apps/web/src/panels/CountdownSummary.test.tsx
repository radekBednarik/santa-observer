import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { departureUtc, getJourneyState, parseRoute, returnUtc } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { Countdown } from './Countdown.tsx';
import { InfoPanel } from './InfoPanel.tsx';
import { Summary } from './Summary.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
function at(t: number) {
  useAppStore.setState({ route, snapshot: getJourneyState(route, Y, t), snapshotNowUtc: t });
  render(
    <>
      <Countdown />
      <InfoPanel />
      <Summary />
    </>,
  );
}

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

describe('phase panels', () => {
  it('shows only the countdown before departure, with days', () => {
    at(departureUtc(route, Y) - (2 * 86_400_000 + 3_600_000));
    expect(screen.getByTestId('countdown-time').textContent).toBe('2d 01:00:00');
    expect(screen.queryByTestId('info-panel')).toBeNull();
    expect(screen.queryByTestId('summary')).toBeNull();
  });

  it('teases the first encounter before departure without naming it (specs/024)', () => {
    at(departureUtc(route, Y) - 3_600_000);
    const tease = screen.getByTestId('countdown-first-encounter').textContent;
    expect(tease).toMatch(/^Something odd awaits on the way: first surprise at /);
    expect(tease).not.toMatch(/UFO|jet|stork|geese|balloon|station|portal|parallel/i);
  });

  it('shows only the live info panel during the journey', () => {
    at(departureUtc(route, Y) + 3_600_000);
    expect(screen.getByTestId('info-panel')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull();
    expect(screen.queryByTestId('summary')).toBeNull();
  });

  it('shows only the summary after return, with all stops and the final gifts', () => {
    at(returnUtc(route, Y) + 1000);
    // One gift for every person on Earth (specs/007).
    const total = route.worldPopulation.count;
    expect(screen.getByTestId('summary-stops').textContent).toBe(
      `All ${String(route.stops.length)} of ${String(route.stops.length)}`,
    );
    expect(Number(screen.getByTestId('summary-gifts').textContent.replace(/\D/g, ''))).toBe(total);
    expect(screen.queryByTestId('info-panel')).toBeNull();
    expect(screen.queryByTestId('countdown')).toBeNull();
  });

  it('switches exactly at the boundaries (>= rule)', () => {
    at(departureUtc(route, Y) - 1);
    expect(screen.getByTestId('countdown-time').textContent).toBe('00:00:01');
    cleanup();
    at(departureUtc(route, Y));
    expect(screen.getByTestId('info-panel')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull();
    cleanup();
    at(returnUtc(route, Y));
    expect(screen.getByTestId('summary')).toBeTruthy();
  });

  it('swaps the countdown for live tracking without remounting when departure passes', () => {
    const before = departureUtc(route, Y) - 1000;
    useAppStore.setState({
      route,
      snapshot: getJourneyState(route, Y, before),
      snapshotNowUtc: before,
    });
    render(
      <>
        <Countdown />
        <InfoPanel />
      </>,
    );
    expect(screen.getByTestId('countdown')).toBeTruthy();
    const after = departureUtc(route, Y) + 1000;
    act(() => {
      useAppStore.setState({ snapshot: getJourneyState(route, Y, after), snapshotNowUtc: after });
    });
    expect(screen.queryByTestId('countdown')).toBeNull();
    expect(screen.getByTestId('info-panel')).toBeTruthy();
  });
});
