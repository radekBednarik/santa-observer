// The background music and its composers (specs/027 FR-016), chosen by ear by the project owner.
// Shown in the About dialog; kept in sync with music/CREDITS.md and the files by musicTracks.test.ts.
import christmasVibesUrl from './music/christmas-vibes.mp3?url';
import frostWaltzUrl from './music/frost-waltz.mp3?url';
import frozenStarUrl from './music/frozen-star.mp3?url';
import midvinterUrl from './music/midvinter.mp3?url';
import morningFrostUrl from './music/morning-frost.mp3?url';
import snowyWintersNightUrl from './music/snowy-winters-night.mp3?url';
import winterDaysUrl from './music/winter-days.mp3?url';
import winterUrl from './music/winter.mp3?url';

export type MusicLicence = 'CC BY 3.0' | 'CC BY 4.0';

export const MUSIC_LICENCE_URLS: Readonly<Record<MusicLicence, string>> = {
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
};

export interface MusicTrack {
  /** File name in ./music. */
  file: string;
  /** URL of the bundled file. */
  url: string;
  title: string;
  author: string;
  sourceUrl: string;
  licence: MusicLicence;
}

/** What was changed in every track, as the licences ask to state. */
export const MUSIC_CHANGES =
  'Silence trimmed, loudness matched, re-encoded; crossfaded in the app.';

/** All music together stays under 32 MB (SC-006). */
export const MUSIC_BUDGET_BYTES = 32_000_000;

export const MUSIC_TRACKS: readonly [MusicTrack, ...MusicTrack[]] = [
  {
    file: 'christmas-vibes.mp3',
    url: christmasVibesUrl,
    title: 'Christmas Vibes',
    author: 'Alex-Productions (onsound.eu)',
    sourceUrl: 'https://www.free-stock-music.com/alex-productions-christmas-vibes.html',
    licence: 'CC BY 3.0',
  },
  {
    file: 'frost-waltz.mp3',
    url: frostWaltzUrl,
    title: 'Frost Waltz',
    author: 'Kevin MacLeod',
    sourceUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100516',
    licence: 'CC BY 4.0',
  },
  {
    file: 'frozen-star.mp3',
    url: frozenStarUrl,
    title: 'Frozen Star',
    author: 'Kevin MacLeod',
    sourceUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100356',
    licence: 'CC BY 4.0',
  },
  {
    file: 'midvinter.mp3',
    url: midvinterUrl,
    title: 'Midvinter',
    author: 'Scott Buckley',
    sourceUrl: 'https://www.scottbuckley.com.au/library/midvinter',
    licence: 'CC BY 4.0',
  },
  {
    file: 'morning-frost.mp3',
    url: morningFrostUrl,
    title: 'Morning Frost',
    author: 'Jonathan Shaw (www.jshaw.co.uk)',
    sourceUrl:
      'https://opengameart.org/content/morning-frost-rpg-orchestral-essentials-village-music',
    licence: 'CC BY 3.0',
  },
  {
    file: 'snowy-winters-night.mp3',
    url: snowyWintersNightUrl,
    title: "Snowy Winter's Night",
    author: 'Ted Kerr',
    sourceUrl: 'https://opengameart.org/content/snowy-winters-night',
    licence: 'CC BY 3.0',
  },
  {
    file: 'winter.mp3',
    url: winterUrl,
    title: 'Winter',
    author: 'Alex-Productions (onsound.eu)',
    sourceUrl: 'https://www.free-stock-music.com/alex-productions-winter.html',
    licence: 'CC BY 3.0',
  },
  {
    file: 'winter-days.mp3',
    url: winterDaysUrl,
    title: 'Winter Days',
    author: 'FSM Team',
    sourceUrl: 'https://www.free-stock-music.com/fsm-team-winter-days.html',
    licence: 'CC BY 4.0',
  },
];
