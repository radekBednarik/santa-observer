import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveBasePath } from './basePath.ts';

/** URL prefix the app is served under, e.g. `/santa/` (specs/002-subpath-deployment). */
const base = resolveBasePath(process.env.BASE_PATH);

/** Runtime config defaults; must match docker/web/Dockerfile and compose.yaml. */
const DEFAULT_CONFIG = {
  tilesUrl: 'https://tiles.openfreemap.org/planet',
  glyphsUrl: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
  imageryUrl:
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
  imageryAttribution:
    'Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
  imageryMaxZoom: 14,
  // Empty: the client uses its bundled city lights (specs/015).
  nightLightsUrl: '',
  nightLightsAttribution: '',
};

/**
 * Dev-server stand-ins for the Nginx endpoints, with the same response shapes
 * (contracts/http-api.md), under the same prefix. Env vars override the defaults as in
 * production.
 */
function devApi(): Plugin {
  const timePath = `${base}api/time`;
  const configPath = `${base}config.json`;
  return {
    name: 'santa-dev-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (req.method !== 'GET' || (path !== timePath && path !== configPath)) {
          next();
          return;
        }
        const body =
          path === timePath
            ? { serverTimeMs: Date.now() }
            : {
                tilesUrl: process.env.TILES_URL ?? DEFAULT_CONFIG.tilesUrl,
                glyphsUrl: process.env.GLYPHS_URL ?? DEFAULT_CONFIG.glyphsUrl,
                attribution: process.env.MAP_ATTRIBUTION ?? DEFAULT_CONFIG.attribution,
                imageryUrl: process.env.IMAGERY_URL ?? DEFAULT_CONFIG.imageryUrl,
                imageryAttribution:
                  process.env.IMAGERY_ATTRIBUTION ?? DEFAULT_CONFIG.imageryAttribution,
                // The client validates it (integer 0-22) like the Nginx value.
                imageryMaxZoom: process.env.IMAGERY_MAX_ZOOM ?? DEFAULT_CONFIG.imageryMaxZoom,
                nightLightsUrl: process.env.NIGHT_LIGHTS_URL ?? DEFAULT_CONFIG.nightLightsUrl,
                nightLightsAttribution:
                  process.env.NIGHT_LIGHTS_ATTRIBUTION ?? DEFAULT_CONFIG.nightLightsAttribution,
              };
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', path === timePath ? 'no-store' : 'no-cache');
        res.end(JSON.stringify(body));
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), devApi()],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        // The route is fetched at runtime; give it a stable, cacheable path (contracts/http-api.md).
        assetFileNames: (asset) =>
          asset.names.includes('route.json')
            ? 'data/route.[hash].json'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
