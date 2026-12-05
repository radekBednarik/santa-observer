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
    expect(screen.getByTestId('about-map').textContent).toMatch(/^Map: Custom tiles © OSM\./);
    expect(screen.queryByRole('link', { name: 'OpenFreeMap', hidden: true })).toBeNull();
    expect(screen.getByTestId('about').textContent).toContain(route.routeVersion);
  });

  it('links the licence and data sources, opening safely in a new tab', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const links = screen.getAllByRole('link', { hidden: true });
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.geonames.org/',
      'https://creativecommons.org/licenses/by/4.0/',
      'https://www.openstreetmap.org/copyright',
      'https://openmaptiles.org/',
      'https://openfreemap.org/',
    ]);
    for (const link of links) expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
