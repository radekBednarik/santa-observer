// Runtime map settings shared by every deployment target (specs/018-cloudflare-workers
// data-model "Runtime settings"), keyed by their environment variable names.
// The Pi files (compose.yaml, docker/web/Dockerfile) repeat these values; a drift test in
// apps/edge keeps them equal. Used by the Vite dev server and the Cloudflare Worker.

export const RUNTIME_SETTING_NAMES = [
  'TILES_URL',
  'GLYPHS_URL',
  'MAP_ATTRIBUTION',
  'IMAGERY_URL',
  'IMAGERY_ATTRIBUTION',
  'IMAGERY_MAX_ZOOM',
  'NIGHT_LIGHTS_URL',
  'NIGHT_LIGHTS_ATTRIBUTION',
  'MAP_CONNECT_SRC',
] as const;

export type RuntimeSettingName = (typeof RUNTIME_SETTING_NAMES)[number];

/** All values are strings, as they arrive from the environment. */
export type RuntimeSettings = Readonly<Record<RuntimeSettingName, string>>;

export const RUNTIME_DEFAULTS: RuntimeSettings = Object.freeze({
  TILES_URL: 'https://tiles.openfreemap.org/planet',
  GLYPHS_URL: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  MAP_ATTRIBUTION: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
  // Satellite basemap: free, no key (EOX Sentinel-2 cloudless, CC BY-NC-SA 4.0; specs/004).
  IMAGERY_URL:
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
  IMAGERY_ATTRIBUTION:
    'Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
  IMAGERY_MAX_ZOOM: '14',
  // Empty: the client uses its bundled city lights (specs/015).
  NIGHT_LIGHTS_URL: '',
  NIGHT_LIGHTS_ATTRIBUTION: '',
  // Origins the browser may fetch map data from (CSP connect-src); must list the imagery origin.
  MAP_CONNECT_SRC: 'https://tiles.openfreemap.org https://tiles.maps.eox.at',
});
