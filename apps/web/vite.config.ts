import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { RUNTIME_DEFAULTS, type RuntimeSettingName } from '@santa/core';
import { resolveBasePath } from './basePath.ts';

/** URL prefix the app is served under, e.g. `/santa/` (specs/002-subpath-deployment). */
const base = resolveBasePath(process.env.BASE_PATH);

/** A runtime setting from the environment, else the shared default (specs/018). */
function setting(name: RuntimeSettingName): string {
  return process.env[name] ?? RUNTIME_DEFAULTS[name];
}

function maxZoom(raw: string): number | string {
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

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
                tilesUrl: setting('TILES_URL'),
                glyphsUrl: setting('GLYPHS_URL'),
                attribution: setting('MAP_ATTRIBUTION'),
                imageryUrl: setting('IMAGERY_URL'),
                imageryAttribution: setting('IMAGERY_ATTRIBUTION'),
                // A JSON number as in production when it is digits; anything else is passed
                // through for the client to refuse (it falls back to 14), as before.
                imageryMaxZoom: maxZoom(setting('IMAGERY_MAX_ZOOM')),
                nightLightsUrl: setting('NIGHT_LIGHTS_URL'),
                nightLightsAttribution: setting('NIGHT_LIGHTS_ATTRIBUTION'),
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
        // The route and the place names (specs/020) are fetched at runtime; give them a stable,
        // cacheable path (contracts/http-api.md).
        assetFileNames: (asset) =>
          asset.names.includes('route.json')
            ? 'data/route.[hash].json'
            : asset.names.includes('places.json')
              ? 'data/places.[hash].json'
              : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
