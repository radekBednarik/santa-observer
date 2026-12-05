// URL path prefix the app is served under (specs/002-subpath-deployment/data-model.md).
// Used at build time by vite.config.ts; the same value reaches Nginx through the Docker build.

export const DEFAULT_BASE_PATH = '/santa';

/** One or more `/segment`s of lowercase letters, digits, `-` and `_`; no trailing slash. */
const VALID_BASE_PATH = /^(?:\/[a-z0-9_-]+)+$/;

/** Validate `BASE_PATH` and return it with a trailing slash (Vite's `base`). */
export function resolveBasePath(raw: string | undefined): string {
  const value = raw === undefined || raw === '' ? DEFAULT_BASE_PATH : raw;
  if (!VALID_BASE_PATH.test(value)) {
    throw new Error(
      `Invalid BASE_PATH ${JSON.stringify(value)}: use "/" followed by lowercase letters, digits, ` +
        `"-" or "_" (more "/"-separated segments allowed), without a trailing slash, ` +
        `for example BASE_PATH=/santa`,
    );
  }
  return `${value}/`;
}
