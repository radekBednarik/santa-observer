// Runtime map configuration from GET <BASE_PATH>/config.json (contracts/http-api.md). Never throws.
export interface AppConfig {
  tilesUrl: string;
  glyphsUrl: string;
  attribution: string;
  /** Satellite imagery (specs/004): raster XYZ template with {z}, {x} and {y}, 256 px tiles. */
  imageryUrl: string;
  imageryAttribution: string;
  /** Finest zoom the imagery has; deeper zooms show it enlarged. Integer 0-22. */
  imageryMaxZoom: number;
}

/** Must match docker/web/Dockerfile, compose.yaml and the Vite dev plugin. */
export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  tilesUrl: 'https://tiles.openfreemap.org/planet',
  glyphsUrl: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
  // Free, no key or account; CC BY-NC-SA 4.0 (specs/004 research R1).
  imageryUrl:
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
  imageryAttribution:
    'Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
  imageryMaxZoom: 14,
});

const nonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** An integer zoom 0-22, given as a number or as a plain digit string (env values are text). */
function zoomLevel(value: unknown): number | undefined {
  const zoom =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isInteger(zoom) && zoom >= 0 && zoom <= 22 ? zoom : undefined;
}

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
    imageryUrl: nonEmptyString(record.imageryUrl) ? record.imageryUrl : DEFAULT_CONFIG.imageryUrl,
    imageryAttribution: nonEmptyString(record.imageryAttribution)
      ? record.imageryAttribution
      : DEFAULT_CONFIG.imageryAttribution,
    imageryMaxZoom: zoomLevel(record.imageryMaxZoom) ?? DEFAULT_CONFIG.imageryMaxZoom,
  };
}
