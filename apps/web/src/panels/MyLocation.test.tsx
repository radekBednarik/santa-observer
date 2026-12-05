import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { arrivalUtc, getJourneyState, parseRoute } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { MyLocation } from './MyLocation.tsx';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const Y = 2026;
const prague = route.stops.findIndex((s) => s.name === 'Prague');

function setGeolocation(geolocation: unknown) {
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
}

function renderAt(t: number) {
  useAppStore.setState({ route, snapshot: getJourneyState(route, Y, t), snapshotNowUtc: t });
  render(<MyLocation />);
  fireEvent.click(screen.getByTestId('my-location-open'));
}

const beforePrague = () => arrivalUtc(route, Y, prague) - 3_600_000;

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAppStore.setState(initialAppState);
  setGeolocation(undefined);
});

describe('MyLocation', () => {
  it.each([
    [1, /not allowed/],
    [2, /isn't available/],
    [3, /couldn't be found in time/],
  ])(
    'shows a friendly message for geolocation error %i and keeps search working',
    async (code, text) => {
      setGeolocation({
        getCurrentPosition: (_ok: unknown, fail: (e: object) => void) => {
          fail({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
        },
      });
      renderAt(beforePrague());
      fireEvent.click(screen.getByTestId('area-geolocate'));
      expect((await screen.findByTestId('area-message')).textContent).toMatch(text);
      fireEvent.change(screen.getByTestId('area-search'), { target: { value: 'Prag' } });
      expect(screen.getByRole('option', { name: /Prague, Czechia/ })).toBeTruthy();
    },
  );

  it('explains when the browser has no geolocation at all', async () => {
    renderAt(beforePrague());
    fireEvent.click(screen.getByTestId('area-geolocate'));
    expect((await screen.findByTestId('area-message')).textContent).toMatch(
      /can't share your location/,
    );
  });

  it('after "Use my location" shows the nearest stop note and stores only the stop id', async () => {
    setGeolocation({
      getCurrentPosition: (ok: (p: object) => void) => {
        ok({ coords: { latitude: 50.1, longitude: 14.5 } });
      },
    });
    renderAt(beforePrague());
    fireEvent.click(screen.getByTestId('area-geolocate'));
    expect((await screen.findByTestId('area-nearest')).textContent).toMatch(
      /Prague, \d+ km from you/,
    );
    expect(screen.getByTestId('area-eta').textContent).toMatch(/^Santa arrives/);
    const stored = localStorage.getItem('santa-observer:prefs:v1') ?? '';
    expect(JSON.parse(stored)).toMatchObject({ areaStopId: 'cz-prague' });
    expect(stored).not.toMatch(/50\.1|14\.5/);
  });

  it('chooses a city with the keyboard and keeps focus in the search box', () => {
    renderAt(beforePrague());
    const input = screen.getByTestId('area-search');
    input.focus();
    fireEvent.change(input, { target: { value: 'Prag' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option').id);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useAppStore.getState().areaStopIndex).toBe(prague);
    expect(document.activeElement).toBe(input);
    expect(screen.getByTestId('area-distance').textContent).toMatch(/km away/);
  });

  it('Escape clears the suggestions, then closes the panel', () => {
    renderAt(beforePrague());
    const input = screen.getByTestId('area-search');
    fireEvent.change(input, { target: { value: 'Prag' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('option')).toBeNull();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByTestId('my-location')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('my-location-open'));
  });

  it('says when Santa has already visited the chosen city, and Clear resets it', () => {
    renderAt(arrivalUtc(route, Y, prague));
    fireEvent.change(screen.getByTestId('area-search'), { target: { value: 'Prag' } });
    fireEvent.click(screen.getByRole('option', { name: /Prague/ }));
    expect(screen.getByTestId('area-eta').textContent).toMatch(/^Santa visited/);
    expect(localStorage.getItem('santa-observer:prefs:v1')).toMatch(/cz-prague/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(useAppStore.getState().areaStopIndex).toBeNull();
    expect(localStorage.getItem('santa-observer:prefs:v1') ?? '').not.toMatch(/cz-prague/);
    expect(screen.queryByTestId('area-status')).toBeNull();
  });

  it('starts fresh on every opening: no old message or query, however it was closed', async () => {
    renderAt(beforePrague());
    fireEvent.click(screen.getByTestId('area-geolocate'));
    await screen.findByTestId('area-message');
    fireEvent.click(screen.getByTestId('my-location-open')); // close
    fireEvent.click(screen.getByTestId('my-location-open')); // reopen
    expect(screen.queryByTestId('area-message')).toBeNull();

    fireEvent.change(screen.getByTestId('area-search'), { target: { value: 'Prag' } });
    act(() => {
      useAppStore.getState().selectStop(5); // closed by the map, not by the panel
    });
    fireEvent.click(screen.getByTestId('my-location-open'));
    expect(screen.getByTestId<HTMLInputElement>('area-search').value).toBe('');
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('keeps the highlighted option scrolled into view', () => {
    const scrolled: string[] = [];
    // jsdom has no scrollIntoView: install a recorder for this test only.
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value(this: Element) {
        scrolled.push(this.id);
      },
    });
    try {
      renderAt(beforePrague());
      const input = screen.getByTestId('area-search');
      fireEvent.change(input, { target: { value: 'a' } });
      fireEvent.keyDown(input, { key: 'ArrowUp' }); // wraps to the last option
      const options = screen.getAllByRole('option');
      expect(scrolled.at(-1)).toBe(options.at(-1)?.id);
    } finally {
      if (descriptor) Object.defineProperty(Element.prototype, 'scrollIntoView', descriptor);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('does not announce a saved area on load, only one chosen in this session', () => {
    useAppStore.setState({ areaStopIndex: prague });
    renderAt(beforePrague());
    const announcer = () => document.querySelector('.sr-only[role="status"]')?.textContent;
    expect(screen.getByTestId('area-eta')).toBeTruthy();
    expect(announcer()).toBe('');
    fireEvent.change(screen.getByTestId('area-search'), { target: { value: 'Prag' } });
    fireEvent.click(screen.getByRole('option', { name: /Prague/ }));
    expect(announcer()).toMatch(/^Prague: Santa arrives/);
  });

  it('closes when a stop is selected on the map (one card at a time)', async () => {
    renderAt(beforePrague());
    act(() => {
      useAppStore.getState().selectStop(5);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('my-location')).toBeNull();
    });
  });
});
