// The guide version a visitor has seen (specs/013 research R4). Kept apart from the view
// preferences; storage can be blocked or full, so failures count as "not seen" and are ignored.

/** Bump to show the guide once more to every visitor (e.g. after documenting a new feature). */
export const GUIDE_VERSION = 1;
export const GUIDE_KEY = 'santa-observer:guide:v';

/** True when the remembered version is missing, unreadable or older than `GUIDE_VERSION`. */
export function shouldAutoOpenGuide(storage: Storage | undefined = safeStorage()): boolean {
  let raw: string | null;
  try {
    raw = storage?.getItem(GUIDE_KEY) ?? null;
  } catch {
    return true;
  }
  if (raw === null || !/^\d+$/.test(raw)) return true;
  return Number(raw) < GUIDE_VERSION;
}

/** Remember that the current guide version was seen (any way of closing it, FR-004). */
export function markGuideSeen(storage: Storage | undefined = safeStorage()): void {
  try {
    storage?.setItem(GUIDE_KEY, String(GUIDE_VERSION));
  } catch {
    // Ignore: the guide may simply open again on the next visit (FR-006).
  }
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
