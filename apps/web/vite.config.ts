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
};

/**
 * Dev-server stand-ins for the Caddy endpoints, with the same response shapes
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
