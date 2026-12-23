// Every panel names the chosen gift-bringer (specs/012 FR-018, SC-006).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  arrivalUtc,
  bringerRoute,
  departureUtc,
  getJourneyState,
  parseRoute,
  returnUtc,
} from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { TIME_NOTICE } from '../app/notices.ts';
import { ChaseButton } from '../panels/ChaseButton.tsx';
import { Countdown } from '../panels/Countdown.tsx';
import { FollowButton } from '../panels/FollowButton.tsx';
import { InfoPanel } from '../panels/InfoPanel.tsx';
import { Notices } from '../panels/Notices.tsx';
import { SoundButton } from '../panels/SoundButton.tsx';
import { StatusView } from '../panels/StatusView.tsx';
import { StopDetails } from '../panels/StopDetails.tsx';
import { Summary } from '../panels/Summary.tsx';
import { formatLocalTime } from '../panels/format.ts';

const base = parseRoute(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/route-data/data/route.json'),
      'utf8',
    ),
  ),
);
const route = bringerRoute(base, 'jezisek');
const Y = 2026;

function jezisekAt(now: number, extra: Partial<ReturnType<typeof useAppStore.getState>> = {}) {
  useAppStore.setState({
    baseRoute: base,
    route,
    bringer: 'jezisek',
    snapshot: getJourneyState(route, Y, now),
    snapshotNowUtc: now,
    ...extra,
  });
}

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
  vi.unstubAllGlobals();
});

describe('texts with Ježíšek chosen', () => {
  it('counts down in Bethlehem', () => {
    jezisekAt(departureUtc(route, Y) - 60_000);
    render(<Countdown />);
    expect(screen.getByRole('heading').textContent).toBe('Ježíšek is getting ready in Bethlehem');
  });

  it('comes back home to Bethlehem', () => {
    jezisekAt(returnUtc(route, Y) + 1000);
    render(<Summary />);
    expect(screen.getByRole('heading').textContent).toBe('Ježíšek is back home in Bethlehem');
  });

  it('flies home to Bethlehem after the last stop', () => {
    jezisekAt(returnUtc(route, Y) - 60_000);
    render(<InfoPanel />);
    expect(screen.getByRole('heading').textContent).toBe('Flying home to Bethlehem');
    expect(screen.getByTestId('info-next-stop').textContent).toBe('Bethlehem');
  });

  it("shows his arrival time, 6 hours before Santa's", () => {
    const now = arrivalUtc(route, Y, 150);
    jezisekAt(now, { selectedStopIndex: 200 });
    render(<StopDetails />);
    const expected = formatLocalTime(arrivalUtc(base, Y, 200) - 6 * 3_600_000);
    expect(screen.getByText('Ježíšek arrives at')).toBeTruthy();
    expect(document.body.textContent).toContain(expected);
  });

  it('names him on the follow, chase and sound buttons', () => {
    vi.stubGlobal('AudioContext', function FakeAudioContext() {
      return undefined;
    });
    jezisekAt(departureUtc(route, Y), { view: '3d' });
    render(
      <>
        <FollowButton />
        <ChaseButton />
        <SoundButton />
      </>,
    );
    expect(screen.getByRole('button', { name: /Follow Ježíšek/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Behind Ježíšek' })).toBeTruthy();
    expect(screen.getByTestId('sound-button').getAttribute('title')).toBe('Bell and effects on');
  });

  it('writes notices in his words', () => {
    jezisekAt(departureUtc(route, Y), { notices: [TIME_NOTICE] });
    render(<Notices />);
    expect(screen.getByTestId('notice-time').textContent).toContain(
      "so Ježíšek's position uses your device clock",
    );
  });

  it('names him in the text status view, with the switch', () => {
    jezisekAt(departureUtc(route, Y));
    render(<StatusView />);
    expect(screen.getByRole('region', { name: "Ježíšek's journey" })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Gift-bringer' })).toBeTruthy();
    // Only the switch's own "Santa" option may name him.
    screen.getByRole('radiogroup').remove();
    expect(document.body.textContent).not.toContain('Santa');
  });
});
