import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFlyoverIndex, parseLandmarkPhotos, parsePlaces, parseRoute } from '@santa/core';
import { preloadLandmarkPhotos, resetLandmarkPhotos } from '../geo/useLandmarkPhotos.ts';
import { initialAppState, useAppStore } from '../app/store.ts';
import { DEFAULT_CONFIG } from '../services/config.ts';
import { BELL_CREDIT, LITTLE_BELL_CREDIT } from '../audio/credits.ts';
import { MUSIC_LICENCE_URLS, MUSIC_TRACKS } from '../audio/musicTracks.ts';
import { ASSET_CREDITS } from '../map/model/credits.ts';
import { About, mapSourceLinks } from './About.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);

beforeEach(() => {
  // Photo credits stay loading unless a test loads them (specs/021).
  resetLandmarkPhotos(() => new Promise(() => undefined));
});

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
  resetLandmarkPhotos();
});

describe('About', () => {
  it('credits GeoNames (CC BY 4.0), the configured map attribution and the route version', () => {
    useAppStore.setState({
      route,
      config: {
        ...DEFAULT_CONFIG,
        tilesUrl: 'https://tiles.example.home/planet',
        attribution: 'Custom tiles © OSM',
      },
    });
    render(<About />);
    expect(screen.getByTestId('about-route').textContent).toMatch(/GeoNames.*CC BY 4\.0/);
    expect(screen.getByTestId('about-map').textContent).toMatch(/^Map: Custom tiles © OSM\./);
    expect(screen.queryByRole('link', { name: /OpenFreeMap/, hidden: true })).toBeNull();
    expect(screen.getByTestId('about').textContent).toContain(route.routeVersion);
  });

  it('links the licence and data sources once, opening safely in a new tab', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const links = screen.getAllByRole('link', { hidden: true });
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://creativecommons.org/licenses/by/4.0/',
      'https://openfreemap.org/',
      'https://openmaptiles.org/',
      'https://www.openstreetmap.org/copyright',
      'https://s2maps.eu/',
      'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      'https://earthobservatory.nasa.gov/features/NightLights',
      'https://svs.gsfc.nasa.gov/4851',
      ...ASSET_CREDITS.filter((c) => c.sourceUrl !== '').map((c) => c.sourceUrl),
      'https://www.naturalearthdata.com/',
      ...MUSIC_TRACKS.flatMap((t) => [t.sourceUrl, MUSIC_LICENCE_URLS[t.licence]]),
      BELL_CREDIT.sourceUrl,
      LITTLE_BELL_CREDIT.sourceUrl,
      'https://fonts.google.com/specimen/Mountains+of+Christmas',
    ]);
    for (const link of links) {
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.textContent).toMatch(/\(opens in a new tab\)$/);
    }
    const credits = screen.getByTestId('about').textContent;
    expect(credits.match(/CC BY 4\.0/g)).toHaveLength(
      // the data's own credit + the link + the music
      2 + MUSIC_TRACKS.filter((t) => t.licence === 'CC BY 4.0').length,
    );
    expect(credits).not.toMatch(/\.\./);
  });

  it('credits the configured satellite imagery (specs/004 FR-010)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const text = screen.getByTestId('about-imagery').textContent;
    expect(text).toContain(`Satellite imagery: ${DEFAULT_CONFIG.imageryAttribution}.`);
    expect(text).toContain('CC BY-NC-SA 4.0');
  });

  it('credits a replacement imagery source by its own attribution, without EOX links', () => {
    useAppStore.setState({
      route,
      config: {
        ...DEFAULT_CONFIG,
        imageryUrl: 'https://imagery.example.home/{z}/{x}/{y}.jpg',
        imageryAttribution: 'My own imagery',
      },
    });
    render(<About />);
    expect(screen.getByTestId('about-imagery').textContent).toBe(
      'Satellite imagery: My own imagery.',
    );
    expect(screen.queryByRole('link', { name: /Sentinel-2/, hidden: true })).toBeNull();
  });

  it('credits the city lights on the night side (specs/015 FR-019)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const text = screen.getByTestId('about-night-lights').textContent;
    expect(text).toContain('NASA Black Marble');
    expect(text).toContain('public domain');
    expect(text).not.toMatch(/\.\./);
  });

  it('credits the night sky around the globe (specs/023 FR-016)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const text = screen.getByTestId('about-sky').textContent;
    expect(text).toContain('Yale Bright Star Catalogue');
    expect(text).toContain('NASA/Goddard Space Flight Center Scientific Visualization Studio');
    expect(text).toContain('Gaia DR2: ESA/Gaia/DPAC');
    expect(screen.getByRole('link', { name: /Deep Star Maps 2020/, hidden: true })).toHaveProperty(
      'href',
      'https://svs.gsfc.nasa.gov/4851',
    );
  });

  it('credits replacement city lights by their own attribution', () => {
    useAppStore.setState({
      route,
      config: { ...DEFAULT_CONFIG, nightLightsAttribution: 'My own lights' },
    });
    render(<About />);
    const text = screen.getByTestId('about-night-lights').textContent;
    expect(text).toContain('My own lights.');
    expect(text).not.toContain('NASA');
  });

  it('credits every piece of the 3D sleigh team with its licence (specs/003 FR-014)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const text = screen.getByTestId('about-model').textContent;
    for (const credit of ASSET_CREDITS) {
      expect(text).toContain(credit.title);
      expect(text).toContain(credit.author);
      expect(text).toContain(credit.licence);
      if (credit.changes) expect(text).toContain(credit.changes);
    }
  });

  it('credits the festive typeface (specs/011 FR-031)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const font = screen.getByTestId('about-font');
    expect(font.textContent).toContain('Mountains of Christmas');
    expect(font.textContent).toContain('Apache License 2.0');
  });

  it('credits only the map sources the configuration names', () => {
    expect(mapSourceLinks('https://tiles.example.home/planet', 'My own tiles.')).toEqual([]);
    expect(
      mapSourceLinks('https://tiles.example.home/planet', '© OpenStreetMap contributors').map(
        (l) => l.label,
      ),
    ).toEqual(['OpenStreetMap contributors']);
  });

  it('credits the population source, Natural Earth and the jingle bells (specs/007, 008)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    const gifts = screen.getByTestId('about-gifts');
    expect(gifts.textContent).toContain(route.worldPopulation.source);
    expect(gifts.textContent.replace(/\D/g, '')).toContain(String(route.worldPopulation.count));
    expect(within(gifts).getByRole('link', { name: /^Natural Earth/, hidden: true })).toBeTruthy();
    // The place names' source (specs/020 FR-015).
    expect(screen.getByTestId('about-places').textContent).toContain('Natural Earth');
    const bells = screen.getByTestId('about-bells');
    const link = within(bells).getByRole('link', {
      name: new RegExp(`^${BELL_CREDIT.title}`),
      hidden: true,
    });
    expect(link.getAttribute('href')).toBe(BELL_CREDIT.sourceUrl);
    expect(bells.textContent).toContain(BELL_CREDIT.author);
    expect(bells.textContent).toContain(BELL_CREDIT.licence);
    expect(screen.queryByTestId('about-carols')).toBeNull();
  });

  it('explains who Ježíšek is when he is chosen (specs/012 FR-019)', () => {
    useAppStore.setState({ route, config: DEFAULT_CONFIG, bringer: 'jezisek' });
    render(<About />);
    expect(screen.getByTestId('about-jezisek').textContent).toMatch(
      /Ježíšek is the Czech Christmas gift-bringer, the Christ Child, who brings gifts on\s+Christmas Eve evening\./,
    );
  });
});

describe('About photo credits (specs/021 FR-009)', () => {
  const placeData = parsePlaces(
    JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../../../../packages/route-data/data/places.json'),
        'utf8',
      ),
    ),
  );
  const landmarkPhotos = parseLandmarkPhotos({
    version: 1,
    photos: [
      {
        landmark: 'milford-sound',
        author: 'Jane Doe',
        licence: 'CC0',
        licenceTag: 'Cc-zero',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Milford.jpg',
        alt: 'Mitre Peak above the still fjord',
        width: 640,
        height: 427,
      },
    ],
    none: [],
  });

  it('lists each photo with landmark name, source link, author and licence', async () => {
    resetLandmarkPhotos(() =>
      Promise.resolve({ landmarkPhotos, photoUrl: () => '/assets/m.webp' }),
    );
    useAppStore.setState({
      route,
      config: DEFAULT_CONFIG,
      places: { data: placeData, index: createFlyoverIndex(placeData) },
    });
    render(<About />);
    expect(screen.getByTestId('about-photos').textContent).toContain('Loading…');
    await act(() => preloadLandmarkPhotos());
    const items = within(screen.getByTestId('photo-credits')).getAllByRole('listitem', {
      hidden: true,
    });
    expect(items.map((li) => li.textContent)).toEqual([
      'Milford Sound (opens in a new tab) by Jane Doe (CC0).',
    ]);
    const link = within(items[0] as HTMLElement).getByRole('link', { hidden: true });
    expect(link.getAttribute('href')).toBe('https://commons.wikimedia.org/wiki/File:Milford.jpg');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('leaves the photo credits out when the photos cannot load', async () => {
    const warn = console.warn;
    console.warn = () => undefined;
    resetLandmarkPhotos(() => Promise.reject(new Error('offline')));
    await preloadLandmarkPhotos();
    console.warn = warn;
    useAppStore.setState({ route, config: DEFAULT_CONFIG });
    render(<About />);
    expect(screen.queryByTestId('about-photos')).toBeNull();
  });
});
