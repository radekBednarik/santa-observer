// The jingle-bell recording and its source (specs/008 FR-002, change of 2026-12-06). Shown in the About dialog; kept in
// sync with assets/CREDITS.md and the audio file by credits.test.ts.
import softJingleBellsUrl from './assets/soft-jingle-bells.mp3?url';
import littleBellUrl from './assets/little-bell.wav?url';

export type AudioLicence = 'Public domain' | 'CC0 1.0' | 'Pixabay Content License';

export interface AudioCredit {
  /** File name in ./assets. */
  file: string;
  /** URL of the bundled file. */
  url: string;
  title: string;
  author: string;
  sourceUrl: string;
  licence: AudioLicence;
  /** What was changed from the original. */
  changes: string;
}

/** The bell clips together stay under 1 MB (specs/008 SC-005); the music has its own budget. */
export const AUDIO_BUDGET_BYTES = 1_048_576;

export const BELL_CREDIT: AudioCredit = {
  file: 'soft-jingle-bells.mp3',
  url: softJingleBellsUrl,
  title: 'Soft Jingle Bells 01',
  author: 'Dragon Studio',
  sourceUrl: 'https://pixabay.com/sound-effects/film-special-effects-soft-jingle-bells-01-439600/',
  licence: 'Pixabay Content License',
  changes: 'Unchanged; rung in short, faint phrases.',
};

/** Ježíšek's little bell (specs/012 FR-017): synthesised for this app, dedicated CC0. */
export const LITTLE_BELL_CREDIT: AudioCredit = {
  file: 'little-bell.wav',
  url: littleBellUrl,
  title: 'Little bell',
  author: 'Santa Observer (synthesised)',
  sourceUrl:
    'https://github.com/radekBednarik/santa-observer/blob/main/apps/web/scripts/make-little-bell.ts',
  licence: 'CC0 1.0',
  changes: 'Made for the app; rung now and then.',
};

/** Every shipped audio file, in About order. */
export const AUDIO_CREDITS: readonly AudioCredit[] = [BELL_CREDIT, LITTLE_BELL_CREDIT];
