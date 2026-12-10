import { describe, expect, it } from 'vitest';
import type { Refreshment, RefreshmentState, Route } from '@santa/core';
import { BRINGER_TEXT } from '../bringer/bringer.ts';
import {
  mugsLabel,
  nextRefreshmentLabel,
  refreshingHeadline,
  standName,
} from './refreshmentText.ts';

const pit: Refreshment = {
  id: 'rf-01-pit-stop',
  kind: 'pit-stop',
  leg: 3,
  at: 0.5,
  durationSeconds: 180,
  names: { santa: "Jingle's Eggnog Shack", jezisek: "Gabriel's Cocoa Corner" },
  country: 'Egypt',
  countryCode: 'EG',
};
const drop: Refreshment = {
  id: 'rf-02-air-drop',
  kind: 'air-drop',
  leg: 5,
  at: 0.2,
  durationSeconds: 120,
};
const route = { refreshments: [pit, drop] } as unknown as Route;
const santa = BRINGER_TEXT.santa;
const jezisek = BRINGER_TEXT.jezisek;

const state = (index: number | null): RefreshmentState => ({
  current:
    index === null
      ? null
      : {
          index,
          kind: index === 0 ? 'pit-stop' : 'air-drop',
          phase: 'drinking',
          phaseProgress: 0,
          startUtc: 0,
          endUtc: 1,
        },
  nextIndex: null,
  nextStartUtc: null,
  mugs: 0,
});

describe('refreshment texts (specs/016)', () => {
  it('names a stand by gift-bringer', () => {
    expect(standName(pit, 'santa')).toBe("Jingle's Eggnog Shack");
    expect(standName(pit, 'jezisek')).toBe("Gabriel's Cocoa Corner");
  });

  it('says where the gift-bringer is refreshing', () => {
    expect(refreshingHeadline(route, state(0), 'santa', santa)).toBe(
      "Refreshing at Jingle's Eggnog Shack, Egypt",
    );
    expect(refreshingHeadline(route, state(1), 'santa', santa)).toBe('Eggnog air drop');
    expect(refreshingHeadline(route, state(1), 'jezisek', jezisek)).toBe('Hot cocoa air drop');
    expect(refreshingHeadline(route, state(null), 'santa', santa)).toBeNull();
  });

  it('labels the next refreshment', () => {
    expect(nextRefreshmentLabel(route, 0, 'jezisek')).toBe(
      "Pit stop at Gabriel's Cocoa Corner, Egypt",
    );
    expect(nextRefreshmentLabel(route, 1, 'santa')).toBe('Air drop');
    expect(nextRefreshmentLabel(route, null, 'santa')).toBeNull();
  });

  it('labels the mug counter with the drink', () => {
    expect(mugsLabel(santa)).toBe('Mugs of eggnog');
    expect(mugsLabel(jezisek)).toBe('Mugs of hot cocoa');
  });
});
