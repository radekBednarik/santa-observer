// Words for the funny encounters (specs/024 FR-009 to FR-012): captions, titles and the teaser.
import type { Bringer, EncounterKind } from '@santa/core';
import { BRINGER_TEXT, fillBringer } from '../bringer/bringer.ts';

/** Longest caption once the names are filled in (specs/024 clarification: at most 60). */
export const MAX_CAPTION_LENGTH = 60;

/** A short name for each kind, for the log. */
export const ENCOUNTER_TITLES: Readonly<Record<EncounterKind, string>> = Object.freeze({
  jets: 'Fighter jet escort',
  ufo: 'UFO sighting',
  parallel: 'Visitor from a parallel world',
  stork: 'Stork courier',
  station: 'Space station wave',
  geese: 'Geese formation',
  balloons: 'Lost party balloons',
});

/**
 * Caption variants: `{name}` is the gift-bringer, `{other}` the one from the parallel world.
 * Repeats of a kind use the next variant (the route data numbers them).
 */
export const ENCOUNTER_CAPTIONS: Readonly<Record<EncounterKind, readonly string[]>> = Object.freeze(
  {
    jets: [
      'Fighter jets fly {name} an honour escort!',
      'Jets on the wings: {name} gets VIP treatment',
      'Air force salute! Jets escort {name}',
    ],
    ufo: [
      'A UFO pulls up beside {name}. Beep boop?',
      'Aliens wave at {name} and ask for a gift list',
      'Flying saucer! {name} waves at the little green crew',
    ],
    parallel: [
      'A portal opens: {other} from a parallel world!',
      '{name} meets {other} from another dimension',
      'Through the rift: {other} waves hello to {name}',
    ],
    stork: [
      'A stork courier flies by: fellow delivery service',
      'The stork and {name} nod: busy night for both',
      'Rival courier! A stork with a baby bundle races by',
    ],
    station: [
      'The space station crew flash {name} a hello',
      'Astronauts wave at {name} from orbit',
      'Space station overhead! {name} waves back',
    ],
    geese: [
      'Migrating geese invite {name} into their V',
      'Honk honk! The geese fly in formation with {name}',
      '{name} joins a V of geese for a while',
    ],
    balloons: [
      'Lost party balloons drift by. {name} catches one!',
      'Runaway balloons! {name} saves one for a lucky kid',
      'A bunch of balloons floats past {name}',
    ],
  },
);

const other = (bringer: Bringer): Bringer => (bringer === 'santa' ? 'jezisek' : 'santa');

/** The caption of an encounter in the words of whoever is watched. */
export function encounterCaption(kind: EncounterKind, variant: number, bringer: Bringer): string {
  const list = ENCOUNTER_CAPTIONS[kind];
  const text =
    list[((variant % list.length) + list.length) % list.length] ?? ENCOUNTER_TITLES[kind];
  return fillBringer(text, BRINGER_TEXT[bringer]).replaceAll(
    '{other}',
    BRINGER_TEXT[other(bringer)].name,
  );
}
