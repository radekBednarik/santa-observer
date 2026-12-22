// What the how-to-use guide says (specs/013 FR-010 to FR-014): a pure function of the visitor's
// situation, so every combination can be checked against the feature inventory (research R1).
import type { Bringer } from '@santa/core';
import { BRINGER_TEXT } from '../bringer/bringer.ts';

export interface GuideSituation {
  bringer: Bringer;
  /** The primary pointer: coarse means touch wording (research R5). */
  pointer: 'touch' | 'mouse';
  /** 'unknown' until the first journey snapshot (research R6). */
  phase: 'before' | 'live' | 'after' | 'unknown';
  /** A preview is running. */
  preview: boolean;
  /** The map is shown (false: the text-only view). */
  mapView: boolean;
  /** The 3D globe can be shown. */
  globe: boolean;
  /** The phone layout: no automatic landmark tiles (specs/022). */
  phone: boolean;
  /** Sound can be played. */
  audio: boolean;
}

export type GuidePageId = 'welcome' | 'map' | 'follow' | 'location' | 'settings' | 'preview';

export interface GuidePage {
  id: GuidePageId;
  title: string;
  /** 1 to 7 short items (FR-014). */
  items: readonly string[];
}

/** What the speaker plays, in a sentence (specs/012: sleigh bells for Santa, a bell for Ježíšek). */
const SOUND: Record<Bringer, { what: string; verb: string; pronoun: string }> = {
  santa: { what: 'sleigh bells', verb: 'jingle', pronoun: 'they' },
  jezisek: { what: 'little bell', verb: 'rings', pronoun: 'it' },
};

export function buildGuide(s: GuideSituation): GuidePage[] {
  const { name, drink } = BRINGER_TEXT[s.bringer];
  const touch = s.pointer === 'touch';
  const press = touch ? 'Tap' : 'Click';
  const globe = s.mapView && s.globe;
  const sound = SOUND[s.bringer];

  const welcome: string[] = [
    s.mapView
      ? `Watch ${name} fly around the world on Christmas Eve, live on ${
          s.globe ? 'a 2D map or a 3D globe' : 'the map'
        }.`
      : `Watch ${name} fly around the world on Christmas Eve, shown as text on this device.`,
  ];
  if (s.phase === 'before')
    welcome.push(`Before departure a countdown shows when ${name} sets off.`);
  if (s.phase === 'live')
    welcome.push(
      `The panel shows where ${name} is, the next stop and when he arrives, stops visited and gifts delivered.`,
      // specs/016: the refreshments and their counter.
      `About every two hours ${name} has a mug of ${drink}: at a pit stop on land or from an air drop over the sea. The panel shows the next one and counts the mugs.`,
      // specs/024: the funny encounters and their log.
      `Keep an eye on the sky: funny encounters happen on the way, from a fighter jet escort to a UFO. Open "Encounters" in the panel to see the ones so far.`,
    );
  if (s.phase === 'after')
    welcome.push(
      `After the journey a summary shows the stops visited and all the gifts delivered.`,
    );
  if (!s.preview && (s.phase === 'before' || s.phase === 'after'))
    welcome.push('Watch preview plays the whole journey sped up, any day of the year.');

  const map: string[] = [];
  const follow: string[] = [];
  if (s.mapView) {
    if (touch) {
      map.push('Drag with one finger to move the map; pinch or double-tap to zoom.');
    } else {
      map.push(
        'Drag to move the map; scroll or double-click to zoom in (Shift + double-click zooms out).',
      );
      map.push('With the map selected, arrow keys move it and + / − zoom.');
    }
    map.push(
      s.globe
        ? `${press} 2D map / 3D globe to switch between the flat map and the globe.`
        : '2D map / 3D globe: this device can only show the 2D map.',
    );
    if (globe) {
      map.push(
        touch
          ? 'On the globe, twist or drag up and down with two fingers: it turns and tilts.'
          : 'On the globe, right-drag, Ctrl + drag or Shift + arrow keys: it turns and tilts.',
      );
      map.push(`${press} the compass to bring north back up.`);
    }
    map.push(
      touch
        ? 'Tap a city for its details; close them with × or tap elsewhere.'
        : 'Click a city for its details; close them with ×, Esc or a click elsewhere.',
    );

    follow.push(
      `Follow ${name} keeps him in the centre, also while you zoom; moving the 2D map yourself stops following.`,
    );
    if (globe) {
      follow.push(
        touch
          ? `On the globe while following, drag with one finger to circle around ${name}; he stays in the centre.`
          : `On the globe while following, drag or use the arrow keys to circle around ${name}; he stays in the centre.`,
      );
      follow.push(
        `Behind ${name} turns the globe with his direction of travel; turning it by hand stops this.`,
      );
      if (!s.phone)
        follow.push(
          'Meanwhile tiles about the landmarks in view open by themselves; the monument button turns them on or off.',
        );
    }
  }

  const location: string[] = [
    touch
      ? 'My location: type your city and tap it in the list.'
      : 'My location: type your city and pick it from the list (arrow keys and Enter, or click).',
    'Use my location finds the nearest stop; your position never leaves your device.',
    `You then see when ${name} arrives there (or visited) and how far away he is${
      s.mapView ? '; the stop is marked on the map' : ''
    }. Clear removes it.`,
  ];

  const settings: string[] = [];
  if (s.mapView) settings.push('Night map / Satellite switch the look of the map.');
  settings.push(
    'Gift-bringer: Santa or Ježíšek, the Czech Christ Child: same route on Christmas Eve evening, his own look, bell and colours.',
  );
  if (s.audio) {
    const first = touch ? 'tap' : 'click or key press';
    // The volume follows the camera's distance to him; the text view plays at a fixed level.
    const louder = s.mapView ? ', louder as you zoom in on him' : '';
    settings.push(
      `Speaker button: ${sound.what} on or off. ${cap(sound.pronoun)} ${sound.verb} while ${name} is out, after your first ${first}${louder}.`,
    );
  }
  settings.push('The snowflake button turns snowfall on or off.');
  settings.push('× on a notice dismisses it.');
  settings.push('About shows credits and privacy; How to use opens this guide again.');
  settings.push('Your choices are remembered in this browser.');

  const preview: string[] = s.preview
    ? [
        '1x, 60x and 600x set the preview speed.',
        'Pause / Resume holds or continues it; Restart goes back to departure.',
        'Exit preview returns to the live view; the real departure also ends a preview.',
      ]
    : [];

  const pages: GuidePage[] = [
    { id: 'welcome', title: 'Welcome', items: welcome },
    { id: 'map', title: 'Moving the map', items: map },
    { id: 'follow', title: `Following ${name}`, items: follow },
    { id: 'location', title: 'Your stop', items: location },
    { id: 'settings', title: 'Settings', items: settings },
    { id: 'preview', title: 'Preview', items: preview },
  ];
  return pages.filter((page) => page.items.length > 0);
}

function cap(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
