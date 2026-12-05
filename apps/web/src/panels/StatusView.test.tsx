import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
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
    useAppStore.setState({ route, config: DEFAULT_CONFIG, snapshot });
    render(<StatusView />);
    expect(screen.getByRole('note').textContent).toMatch(/can't display the map/i);
    expect(screen.getByTestId('status-summary').textContent).toMatch(/north pole/i);
    expect(screen.getByTestId('status-summary').textContent).toMatch(
      new RegExp(`of ${String(route.stops.length)}`),
    );
  });
});
