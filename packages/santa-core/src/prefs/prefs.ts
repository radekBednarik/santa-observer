// Device-local view preferences (data-model.md "View Preferences", FR-016, FR-030; basemap:
// specs/004; chase: specs/005).
import type { Route } from '../route/schema.ts';

export type View = '2d' | '3d';
/** The map background (specs/004): the night map or satellite imagery. */
export type Basemap = 'night' | 'satellite';

export interface ViewPreferences {
  view: View;
  follow: boolean;
  basemap: Basemap;
  /** "Behind Santa" chase view on the globe (specs/005 FR-012). */
  chase: boolean;
  /** Carols on or off (specs/007 FR-009); on by default. */
  sound: boolean;
  /** A route stop id, never coordinates (FR-030). */
  areaStopId?: string;
}

export const DEFAULT_PREFERENCES: Readonly<ViewPreferences> = Object.freeze({
  view: '2d',
  follow: true,
  basemap: 'night',
  chase: false,
  sound: true,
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
  const prefs: ViewPreferences = {
    view: record.view === '2d' || record.view === '3d' ? record.view : DEFAULT_PREFERENCES.view,
    follow: typeof record.follow === 'boolean' ? record.follow : DEFAULT_PREFERENCES.follow,
    basemap:
      record.basemap === 'night' || record.basemap === 'satellite'
        ? record.basemap
        : DEFAULT_PREFERENCES.basemap,
    chase: typeof record.chase === 'boolean' ? record.chase : DEFAULT_PREFERENCES.chase,
    sound: typeof record.sound === 'boolean' ? record.sound : DEFAULT_PREFERENCES.sound,
  };
  const area = record.areaStopId;
  if (typeof area === 'string' && route.stops.some((stop) => stop.id === area)) {
    prefs.areaStopId = area;
  }
  return prefs;
}

/** Serialize only the known fields. */
export function serializePreferences(prefs: ViewPreferences): string {
  return JSON.stringify({
    view: prefs.view,
    follow: prefs.follow,
    basemap: prefs.basemap,
    chase: prefs.chase,
    sound: prefs.sound,
    ...(prefs.areaStopId === undefined ? {} : { areaStopId: prefs.areaStopId }),
  });
}
