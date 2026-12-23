// Device-local view preferences (data-model.md "View Preferences", FR-016, FR-030; basemap:
// specs/004; chase: specs/005).
import type { Route } from '../route/schema.ts';
import type { Bringer } from '../bringer/bringer.ts';

export type View = '2d' | '3d';
/** The map background (specs/004): the night map or satellite imagery. */
export type Basemap = 'night' | 'satellite';

export interface ViewPreferences {
  view: View;
  follow: boolean;
  basemap: Basemap;
  /** "Behind Santa" chase view on the globe (specs/005 FR-012). */
  chase: boolean;
  /** Bells and effects on or off (specs/007 FR-009, specs/027 FR-015); on by default. */
  sound: boolean;
  /** Background music on or off (specs/027 FR-008); on by default. */
  music: boolean;
  /** Snowfall over the page (specs/011 FR-026); on by default, also for earlier visitors. */
  snow: boolean;
  /** Landmark tiles open by themselves (specs/022 FR-008); on by default, also for earlier visitors. */
  autoLandmarks: boolean;
  /** Who is observed (specs/012 FR-002): Santa unless Ježíšek was chosen. */
  bringer: Bringer;
  /** A route stop id, never coordinates (FR-030). */
  areaStopId?: string;
}

/**
 * A first visit (nothing saved, or nothing readable): the satellite globe, following Santa from
 * behind, with sound and music on (specs/007 FR-023, specs/027 FR-008).
 */
export const DEFAULT_PREFERENCES: Readonly<ViewPreferences> = Object.freeze({
  view: '3d',
  follow: true,
  basemap: 'satellite',
  chase: true,
  sound: true,
  music: true,
  snow: true,
  autoLandmarks: true,
  bringer: 'santa',
});

/**
 * Fallbacks for a field missing from (or invalid in) saved preferences: a returning visitor keeps
 * the behaviour they had before that field existed (night map: specs/004 FR-007; chase off:
 * specs/005), so new first-visit defaults never change someone's saved setup. `music` has none here: it
 * follows the saved sound choice (specs/027 FR-009).
 */
const FIELD_FALLBACKS: Readonly<Omit<ViewPreferences, 'music'>> = Object.freeze({
  view: '2d',
  follow: true,
  basemap: 'night',
  chase: false,
  sound: true,
  snow: true,
  autoLandmarks: true,
  bringer: 'santa',
});

/** Parse stored preferences field by field; unknown or invalid values fall back. Never throws. */
export function parsePreferences(raw: string | null, route: Route): ViewPreferences {
  let data: unknown;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    data = null;
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { ...DEFAULT_PREFERENCES };
  }
  const record = data as Record<string, unknown>;
  const sound = typeof record.sound === 'boolean' ? record.sound : FIELD_FALLBACKS.sound;
  const prefs: ViewPreferences = {
    view: record.view === '2d' || record.view === '3d' ? record.view : FIELD_FALLBACKS.view,
    follow: typeof record.follow === 'boolean' ? record.follow : FIELD_FALLBACKS.follow,
    basemap:
      record.basemap === 'night' || record.basemap === 'satellite'
        ? record.basemap
        : FIELD_FALLBACKS.basemap,
    chase: typeof record.chase === 'boolean' ? record.chase : FIELD_FALLBACKS.chase,
    sound,
    // Someone who had chosen silence before there was music keeps it.
    music: typeof record.music === 'boolean' ? record.music : sound,
    snow: typeof record.snow === 'boolean' ? record.snow : FIELD_FALLBACKS.snow,
    autoLandmarks:
      typeof record.autoLandmarks === 'boolean'
        ? record.autoLandmarks
        : FIELD_FALLBACKS.autoLandmarks,
    bringer: parseBringer(record.bringer),
  };
  const area = record.areaStopId;
  if (typeof area === 'string' && route.stops.some((stop) => stop.id === area)) {
    prefs.areaStopId = area;
  }
  return prefs;
}

/** A saved gift-bringer, or Santa for anything else (specs/012 FR-002). */
export function parseBringer(value: unknown): Bringer {
  return value === 'jezisek' || value === 'santa' ? value : 'santa';
}

/** Serialize only the known fields. */
export function serializePreferences(prefs: ViewPreferences): string {
  return JSON.stringify({
    view: prefs.view,
    follow: prefs.follow,
    basemap: prefs.basemap,
    chase: prefs.chase,
    sound: prefs.sound,
    music: prefs.music,
    snow: prefs.snow,
    autoLandmarks: prefs.autoLandmarks,
    bringer: prefs.bringer,
    ...(prefs.areaStopId === undefined ? {} : { areaStopId: prefs.areaStopId }),
  });
}
