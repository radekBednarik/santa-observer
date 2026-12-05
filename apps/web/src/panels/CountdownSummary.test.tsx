import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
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

  it('shows only the live info panel during the journey', () => {
    at(departureUtc(route, Y) + 3_600_000);
    expect(screen.getByTestId('info-panel')).toBeTruthy();
    expect(screen.queryByTestId('countdown')).toBeNull();
    expect(screen.queryByTestId('summary')).toBeNull();
  });

  it('shows only the summary after return, with all stops and the final gifts', () => {
    at(returnUtc(route, Y) + 1000);
    const total = route.stops.reduce((sum, stop) => sum + stop.gifts, 0);
    expect(screen.getByTestId('summary-stops').textContent).toBe(
      `All ${String(route.stops.length)} of ${String(route.stops.length)}`,
    );
    expect(Number(screen.getByTestId('summary-gifts').textContent.replace(/\D/g, ''))).toBe(total);
    expect(screen.queryByTestId('info-panel')).toBeNull();
    expect(screen.queryByTestId('countdown')).toBeNull();
  });
});
