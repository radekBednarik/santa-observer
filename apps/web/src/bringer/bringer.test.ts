import { describe, expect, it } from 'vitest';
import { BRINGER_TEXT, fillBringer } from './bringer.ts';

describe('gift-bringer texts (specs/012 FR-018)', () => {
  it("keeps Santa's wording", () => {
    expect(BRINGER_TEXT.santa).toEqual({
      name: 'Santa',
      possessive: "Santa's",
      home: 'the North Pole',
      atHome: 'at the North Pole',
      homeName: 'North Pole',
      soundName: 'Sleigh bells',
      drink: 'eggnog',
      drinkCapital: 'Eggnog',
      helper: 'an elf pilot',
    });
  });

  it('names Ježíšek and Bethlehem', () => {
    expect(BRINGER_TEXT.jezisek).toEqual({
      name: 'Ježíšek',
      possessive: "Ježíšek's",
      home: 'Bethlehem',
      atHome: 'in Bethlehem',
      homeName: 'Bethlehem',
      soundName: 'Bell',
      drink: 'hot cocoa',
      drinkCapital: 'Hot cocoa',
      helper: 'two angels',
    });
  });
});

describe('fillBringer', () => {
  it('writes a shared text in the words of the chosen gift-bringer', () => {
    const text = '{name} left {home}; {possessive} gifts follow. {name}!';
    expect(fillBringer(text, BRINGER_TEXT.santa)).toBe(
      "Santa left the North Pole; Santa's gifts follow. Santa!",
    );
    expect(fillBringer(text, BRINGER_TEXT.jezisek)).toBe(
      "Ježíšek left Bethlehem; Ježíšek's gifts follow. Ježíšek!",
    );
  });
});
