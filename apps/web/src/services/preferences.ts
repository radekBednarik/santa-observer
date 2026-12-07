// Persist view preferences in localStorage (FR-016). Storage can be unavailable (private mode,
// disabled storage, quota): failures are ignored and defaults used.
import {
  parseBringer,
  parsePreferences,
  type Bringer,
  serializePreferences,
  type Route,
  type ViewPreferences,
} from '@santa/core';

export const PREFERENCES_KEY = 'santa-observer:prefs:v1';

export function loadPreferences(
  route: Route,
  storage: Storage | undefined = safeStorage(),
): ViewPreferences {
  let raw: string | null;
  try {
    raw = storage?.getItem(PREFERENCES_KEY) ?? null;
  } catch {
    raw = null;
  }
  return parsePreferences(raw, route);
}

/**
 * The saved gift-bringer alone, readable before the route loads (specs/012), so the loading and
 * error screens and the theme match the visitor's choice from the first paint.
 */
export function loadSavedBringer(storage: Storage | undefined = safeStorage()): Bringer {
  try {
    const raw = storage?.getItem(PREFERENCES_KEY) ?? null;
    const data: unknown = raw === null ? null : JSON.parse(raw);
    return parseBringer(
      data !== null && typeof data === 'object' ? (data as Record<string, unknown>).bringer : null,
    );
  } catch {
    return 'santa';
  }
}

export function savePreferences(
  prefs: ViewPreferences,
  storage: Storage | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(PREFERENCES_KEY, serializePreferences(prefs));
  } catch {
    // Ignore: preferences are a convenience.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
