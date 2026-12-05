// Persist view preferences in localStorage (FR-016). Storage can be unavailable (private mode,
// disabled storage, quota): failures are ignored and defaults used.
import {
  parsePreferences,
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
