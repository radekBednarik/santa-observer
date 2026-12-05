// Runtime map configuration from GET <BASE_PATH>/config.json (contracts/http-api.md). Never throws.
export interface AppConfig {
  tilesUrl: string;
  glyphsUrl: string;
  attribution: string;
}

/** Must match docker/web/Dockerfile, compose.yaml and the Vite dev plugin. */
export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  tilesUrl: 'https://tiles.openfreemap.org/planet',
  glyphsUrl: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
});

const nonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** Load config, falling back to defaults field by field on any missing or invalid value. */
export async function loadConfig(
  fetchImpl: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<AppConfig> {
  let raw: unknown;
  try {
    const response = await fetchImpl(`${import.meta.env.BASE_URL}config.json`);
    if (!response.ok) return DEFAULT_CONFIG;
    raw = await response.json();
  } catch {
    return DEFAULT_CONFIG;
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_CONFIG;
  const record = raw as Record<string, unknown>;
  return {
    tilesUrl: nonEmptyString(record.tilesUrl) ? record.tilesUrl : DEFAULT_CONFIG.tilesUrl,
    glyphsUrl: nonEmptyString(record.glyphsUrl) ? record.glyphsUrl : DEFAULT_CONFIG.glyphsUrl,
    attribution: nonEmptyString(record.attribution)
      ? record.attribution
      : DEFAULT_CONFIG.attribution,
  };
}
