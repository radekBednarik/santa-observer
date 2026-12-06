// The jingle-bell recording and its source (specs/008 FR-002, change of 2026-12-06). Shown in the About dialog; kept in
// sync with assets/CREDITS.md and the audio file by credits.test.ts.
import softJingleBellsUrl from './assets/soft-jingle-bells.mp3?url';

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

/** All shipped audio together stays under 1 MB (SC-005). */
export const AUDIO_BUDGET_BYTES = 1_048_576;

export const BELL_CREDIT: AudioCredit = {
  file: 'soft-jingle-bells.mp3',
  url: softJingleBellsUrl,
  title: 'Soft Jingle Bells 01',
  author: 'Dragon Studio',
  sourceUrl: 'https://pixabay.com/sound-effects/film-special-effects-soft-jingle-bells-01-439600/',
  licence: 'Pixabay Content License',
  changes: 'Unchanged; looped in the app.',
};
