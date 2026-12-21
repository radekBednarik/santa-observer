import { describe, expect, it } from 'vitest';
import { ENCOUNTER_KINDS } from '@santa/core';
import {
  ENCOUNTER_CAPTIONS,
  ENCOUNTER_TITLES,
  encounterCaption,
  MAX_CAPTION_LENGTH,
} from './encounterText.ts';

describe('encounter captions', () => {
  it('has a title and at least three captions per kind', () => {
    for (const kind of ENCOUNTER_KINDS) {
      expect(ENCOUNTER_TITLES[kind]).toBeTruthy();
      expect(ENCOUNTER_CAPTIONS[kind].length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps every filled caption within 60 characters, with no placeholder left', () => {
    for (const kind of ENCOUNTER_KINDS) {
      for (const bringer of ['santa', 'jezisek'] as const) {
        for (let v = 0; v < ENCOUNTER_CAPTIONS[kind].length; v++) {
          const text = encounterCaption(kind, v, bringer);
          expect(text.length).toBeLessThanOrEqual(MAX_CAPTION_LENGTH);
          expect(text).not.toMatch(/[{}]/);
        }
      }
    }
  });

  it('names the other gift-bringer as the parallel visitor', () => {
    expect(encounterCaption('parallel', 0, 'santa')).toContain('Ježíšek');
    expect(encounterCaption('parallel', 0, 'jezisek')).toContain('Santa');
  });

  it('wraps the variant number round', () => {
    expect(encounterCaption('jets', 3, 'santa')).toBe(encounterCaption('jets', 0, 'santa'));
  });
});
