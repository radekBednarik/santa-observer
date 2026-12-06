// Carol recordings and their sources (specs/007 FR-007). Shown in the About dialog; kept in sync
// with assets/CREDITS.md and the audio files by credits.test.ts.
import jingleBellsUrl from './assets/jingle-bells.mp3?url';
import oTannenbaumUrl from './assets/o-tannenbaum.mp3?url';
import goodKingWenceslasUrl from './assets/good-king-wenceslas.mp3?url';

export type CarolLicence = 'Public domain' | 'CC0 1.0';

export interface CarolCredit {
  /** File name in ./assets. */
  file: string;
  /** URL of the bundled file, in playlist order. */
  url: string;
  title: string;
  performer: string;
  sourceUrl: string;
  licence: CarolLicence;
}

/** All carol files together may weigh at most 8 MB (research R7). */
export const CAROL_BUDGET_BYTES = 8 * 1_048_576;

/** In playlist order. */
export const CAROL_CREDITS: readonly CarolCredit[] = [
  {
    file: 'jingle-bells.mp3',
    url: jingleBellsUrl,
    title: 'Jingle Bells',
    performer: 'United States Air Force Band of Mid-America',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Jingle_Bells_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3',
    licence: 'Public domain',
  },
  {
    file: 'o-tannenbaum.mp3',
    url: oTannenbaumUrl,
    title: 'O Tannenbaum',
    performer: 'U.S. Army Band "Pershing\'s Own" Chorus',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:U.S._Army_Band_-_O_Tannenbaum.ogg',
    licence: 'Public domain',
  },
  {
    file: 'good-king-wenceslas.mp3',
    url: goodKingWenceslasUrl,
    title: 'Good King Wenceslas',
    performer: 'U.S. Army Band "Pershing\'s Own" Chorus',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:U.S._Army_Band_-_Good_King_Wenceslaus.ogg',
    licence: 'Public domain',
  },
];
