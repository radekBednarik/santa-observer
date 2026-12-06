// The sleigh-bell recording and its source (specs/008 FR-002). Shown in the About dialog; kept in
// sync with assets/CREDITS.md and the audio file by credits.test.ts.
import sleighBellUrl from './assets/sleigh-bell.wav?url';

export type AudioLicence = 'Public domain' | 'CC0 1.0';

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
  file: 'sleigh-bell.wav',
  url: sleighBellUrl,
  title: 'Sleigh bells',
  author: 'The Midnite Wolf',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav',
  licence: 'CC0 1.0',
  changes: 'One shake cut out, faded and normalised.',
};
