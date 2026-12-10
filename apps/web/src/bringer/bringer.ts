// What the interface calls each gift-bringer (specs/012 FR-018, contracts/ui-and-prefs.md).
import type { Bringer } from '@santa/core';

export interface BringerText {
  /** "Santa" / "Ježíšek". */
  name: string;
  possessive: string;
  /** The home place, e.g. "the North Pole". */
  home: string;
  /** "at the North Pole" / "in Bethlehem". */
  atHome: string;
  /** The home place as a label: "North Pole" / "Bethlehem". */
  homeName: string;
  /** What the speaker button turns on and off. */
  soundName: string;
  /** The refreshment drink (specs/016 FR-020): "eggnog" / "hot cocoa". */
  drink: string;
  /** The drink at the start of a sentence or label: "Eggnog" / "Hot cocoa". */
  drinkCapital: string;
  /** Who flies in with an air drop: "an elf pilot" / "two angels". */
  helper: string;
}

export const BRINGER_TEXT: Readonly<Record<Bringer, Readonly<BringerText>>> = Object.freeze({
  santa: Object.freeze({
    name: 'Santa',
    possessive: "Santa's",
    home: 'the North Pole',
    atHome: 'at the North Pole',
    homeName: 'North Pole',
    soundName: 'Sleigh bells',
    drink: 'eggnog',
    drinkCapital: 'Eggnog',
    helper: 'an elf pilot',
  }),
  jezisek: Object.freeze({
    name: 'Ježíšek',
    possessive: "Ježíšek's",
    home: 'Bethlehem',
    atHome: 'in Bethlehem',
    homeName: 'Bethlehem',
    soundName: 'Bell',
    drink: 'hot cocoa',
    drinkCapital: 'Hot cocoa',
    helper: 'two angels',
  }),
});

/**
 * Fill `{name}`, `{possessive}` and `{home}` in a text written for any gift-bringer (notices are
 * stored once and shown in the words of whoever is chosen when they are read).
 */
export function fillBringer(text: string, bringer: Readonly<BringerText>): string {
  return text
    .replaceAll('{name}', bringer.name)
    .replaceAll('{possessive}', bringer.possessive)
    .replaceAll('{home}', bringer.home);
}
