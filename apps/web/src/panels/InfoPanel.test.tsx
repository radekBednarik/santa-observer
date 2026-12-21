import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  arrivalUtc,
  createFlyoverIndex,
  flyoverText,
  parsePlaces,
  departFromStopUtc,
  departureUtc,
  getJourneyState,
  parseRoute,
  encounterTimes,
  refreshmentTimes,
  returnUtc,
} from '@santa/core';
import { fireEvent, within } from '@testing-library/react';
import { encounterCaption } from '../encounters/encounterText.ts';
import { initialAppState, useAppStore } from '../app/store.ts';
import { InfoPanel } from './InfoPanel.tsx';
import { formatAltitude, formatSpeed } from './format.ts';

const route = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const placeData = parsePlaces(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/places.json'),
      'utf8',
    ),
  ),
);
const places = { data: placeData, index: createFlyoverIndex(placeData) };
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

  describe('speed and altitude (specs/017)', () => {
    /** The value next to a fact's label, found through the <dt> (FR-012). */
    const fact = (label: string) => {
      const term = screen.getByText(label, { selector: 'dt' });
      return term.nextElementSibling?.textContent;
    };

    it('shows the current speed and altitude while in flight', () => {
      const t = departFromStopUtc(route, Y, 100) + 10 * 60_000;
      show(t);
      const { flight } = getJourneyState(route, Y, t);
      expect(flight.speedKmh).toBeGreaterThan(0);
      expect(screen.getByTestId('info-speed').textContent).toBe(formatSpeed(flight.speedKmh));
      expect(screen.getByTestId('info-altitude').textContent).toBe(
        formatAltitude(flight.altitudeM),
      );
      expect(fact('Speed')).toBe(formatSpeed(flight.speedKmh));
      expect(fact('Altitude')).toBe(formatAltitude(flight.altitudeM));
    });

    it('reads 0 km/h and 0 m while delivering at a stop', () => {
      show(arrivalUtc(route, Y, 42) + 1000);
      expect(screen.getByTestId('info-speed').textContent).toBe('0 km/h');
      expect(screen.getByTestId('info-altitude').textContent).toBe('0 m');
    });

    it('sits right after "Arrives in" and before "Stops visited" (FR-013)', () => {
      show(departFromStopUtc(route, Y, 100) + 1000);
      const labels = [...document.querySelectorAll('.info-facts dt')].map((dt) => dt.textContent);
      const i = labels.indexOf('Arrives in');
      expect(labels.slice(i, i + 4)).toEqual(['Arrives in', 'Speed', 'Altitude', 'Stops visited']);
    });
  });

  describe('flying over (specs/020)', () => {
    const flying = () => departFromStopUtc(route, Y, 100) + 5 * 60_000;

    it('names what lies below while flying, right after "Next stop" (FR-001)', () => {
      useAppStore.setState({ places });
      const t = flying();
      show(t);
      const expected = flyoverText(places.index, getJourneyState(route, Y, t).position);
      expect(screen.getByTestId('info-flyover').textContent).toBe(expected);
      const labels = [...document.querySelectorAll('.info-facts dt')].map((dt) => dt.textContent);
      expect(labels.slice(0, 3)).toEqual(['Next stop', 'Flying over', 'Arrives in']);
    });

    it('is hidden while delivering at a stop, keeping its place so the panel does not jump', () => {
      useAppStore.setState({ places });
      show(arrivalUtc(route, Y, 42) + 1000);
      expect(screen.queryByTestId('info-flyover')).toBeNull();
      const placeholder = document.querySelector('.info-fact-placeholder');
      expect(placeholder?.getAttribute('aria-hidden')).toBe('true');
    });

    it('is gone while the place data is loading or failed (FR-017)', () => {
      show(flying());
      expect(screen.queryByTestId('info-flyover')).toBeNull();
      expect(document.querySelector('.info-fact-placeholder')).toBeNull();
      cleanup();
      useAppStore.setState({ places: 'failed' });
      show(flying());
      expect(screen.queryByTestId('info-flyover')).toBeNull();
    });
  });
});

describe('InfoPanel encounters (specs/024)', () => {
  const times = encounterTimes(route, Y);
  const first = times[0]!;
  const second = times[1]!;

  it('makes the caption the headline while an encounter happens', () => {
    show(first.startUtc + 40_000);
    const e = route.encounters![0]!;
    expect(screen.getByTestId('info-encounter').textContent).toBe(
      encounterCaption(e.kind, e.caption, 'santa'),
    );
  });

  it('counts encounters and counts down to the next one without naming it', () => {
    show(first.endUtc + 1000);
    const fact = screen.getByTestId('info-encounters');
    expect(fact.textContent).toMatch(/^1 · next in \d+:\d\d:\d\d$/);
    const [h, m, sec] = screen
      .getByTestId('info-next-encounter-countdown')
      .textContent.split(':')
      .map(Number);
    expect(h! * 3600 + m! * 60 + sec!).toBe(
      Math.floor((second.startUtc - first.endUtc - 1000) / 1000),
    );
    expect(fact.textContent).not.toMatch(/UFO|jet|stork|geese|balloon|station|portal/i);
  });

  it('lists the encounters so far, newest first, in the log', () => {
    show(second.startUtc + 1000);
    fireEvent.click(screen.getByTestId('info-encounters'));
    const items = within(screen.getByTestId('encounters-dialog')).getAllByTestId(
      'encounter-log-item',
    );
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain(route.encounters![1]!.place);
    expect(items[1]!.textContent).toContain(route.encounters![0]!.place);
  });

  it('hides the countdown when no encounter is left', () => {
    show(times.at(-1)!.endUtc + 1000);
    expect(screen.getByTestId('info-encounters').textContent).toBe(String(times.length));
    expect(screen.queryByTestId('info-next-encounter-countdown')).toBeNull();
  });
});
