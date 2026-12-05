import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { parseRoute } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { About } from './About.tsx';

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

describe('About', () => {
  it('credits GeoNames (CC BY 4.0), the configured map attribution and the route version', () => {
    useAppStore.setState({
      route,
      config: { ...DEFAULT_CONFIG, attribution: 'Custom tiles © OSM' },
    });
    render(<About />);
    expect(screen.getByTestId('about-route').textContent).toMatch(/GeoNames.*CC BY 4\.0/);
    expect(screen.getByTestId('about-map').textContent).toBe('Map: Custom tiles © OSM');
    expect(screen.getByTestId('about').textContent).toContain(route.routeVersion);
  });
});
