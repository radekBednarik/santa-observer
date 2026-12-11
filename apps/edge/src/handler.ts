// The Cloudflare Worker's request handling (specs/018-cloudflare-workers contracts/http-api.md):
// the same endpoints, headers, caching and fallbacks as the Pi's Nginx
// (docker/nginx/default.conf.template), with the app at the site root.
import { RUNTIME_DEFAULTS, type RuntimeSettings } from '@santa/core';
import { securityHeaders } from './headers.ts';
import {
  checkVariableTypes,
  imageryOriginWarning,
  resolveSettings,
  validateSettings,
  type SettingsCheck,
} from './settings.ts';

/** The static-assets binding (wrangler.jsonc `assets.binding`). */
export interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

/** Worker bindings: the assets plus the runtime settings as plain-text variables. */
export interface Env {
  readonly ASSETS: AssetsBinding;
  readonly [variable: string]: unknown;
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
const PLAIN_TEXT = 'text/plain; charset=utf-8';
const ENDPOINTS = new Set(['/api/time', '/config.json', '/healthz']);

interface Deployment {
  readonly settings: RuntimeSettings;
  readonly check: SettingsCheck;
}

// Variables are fixed for the life of an isolate, so each env is checked (and logged) once.
const deployments = new WeakMap<Env, Deployment>();

function deployment(env: Env): Deployment {
  let known = deployments.get(env);
  if (!known) {
    const settings = resolveSettings(env);
    const types = checkVariableTypes(env);
    const check = types.ok ? validateSettings(settings) : types;
    if (!check.ok) console.error(check.error);
    else {
      const warning = imageryOriginWarning(settings);
      if (warning) console.warn(warning);
    }
    known = { settings, check };
    deployments.set(env, known);
  }
  return known;
}

/** Hashed, content-addressed files (Vite `assets/`, route `data/`): served asset-first. */
function isHashedPath(path: string): boolean {
  return path.startsWith('/assets/') || path.startsWith('/data/');
}

function isRead(method: string): boolean {
  return method === 'GET' || method === 'HEAD';
}

/** A response of the Worker's own, with the security headers and the caching rule. */
function own(
  request: Request,
  status: number,
  body: string,
  type: string,
  cache: string | undefined,
  connectSrc: string,
): Response {
  const headers = new Headers({ 'Content-Type': type, ...securityHeaders(connectSrc) });
  if (cache) headers.set('Cache-Control', cache);
  return new Response(request.method === 'HEAD' ? null : body, { status, headers });
}

/** A file from the assets binding, re-headed like Nginx does. */
function file(response: Response, cache: string, connectSrc: string): Response {
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(securityHeaders(connectSrc))) {
    result.headers.set(name, value);
  }
  result.headers.set('Cache-Control', cache);
  return result;
}

function configBody(settings: RuntimeSettings): string {
  // The keys and order of the Nginx config.json; the max zoom is a JSON number (validated).
  return JSON.stringify({
    tilesUrl: settings.TILES_URL,
    glyphsUrl: settings.GLYPHS_URL,
    attribution: settings.MAP_ATTRIBUTION,
    imageryUrl: settings.IMAGERY_URL,
    imageryAttribution: settings.IMAGERY_ATTRIBUTION,
    imageryMaxZoom: Number(settings.IMAGERY_MAX_ZOOM),
    nightLightsUrl: settings.NIGHT_LIGHTS_URL,
    nightLightsAttribution: settings.NIGHT_LIGHTS_ATTRIBUTION,
  });
}

function endpoint(request: Request, path: string, settings: RuntimeSettings): Response {
  const connectSrc = settings.MAP_CONNECT_SRC;
  if (!isRead(request.method)) {
    const response = own(
      request,
      405,
      '405 Method Not Allowed',
      PLAIN_TEXT,
      'no-store',
      connectSrc,
    );
    response.headers.set('Allow', 'GET, HEAD');
    return response;
  }
  switch (path) {
    case '/api/time':
      // Trusted time reference (001 FR-006): whole epoch milliseconds, never cached.
      return own(
        request,
        200,
        JSON.stringify({ serverTimeMs: Date.now() }),
        'application/json',
        'no-store',
        connectSrc,
      );
    case '/config.json':
      return own(request, 200, configBody(settings), 'application/json', 'no-cache', connectSrc);
    default:
      return own(request, 200, 'ok', PLAIN_TEXT, undefined, connectSrc);
  }
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const { settings, check } = deployment(env);
  if (!check.ok) {
    // A Worker cannot refuse to start like the Pi container: fail every request it handles,
    // visibly and uncached, with the default (known-safe) CSP.
    return own(request, 500, check.error, PLAIN_TEXT, 'no-store', RUNTIME_DEFAULTS.MAP_CONNECT_SRC);
  }
  const connectSrc = settings.MAP_CONNECT_SRC;
  const path = new URL(request.url).pathname;
  if (ENDPOINTS.has(path)) return endpoint(request, path, settings);

  const response = await env.ASSETS.fetch(request);
  if (response.status === 404 && isRead(request.method)) {
    // Nginx: a missing hashed file is a real 404; anything else falls back to the app's page.
    if (isHashedPath(path)) {
      return own(request, 404, '404 Not Found', PLAIN_TEXT, 'no-store', connectSrc);
    }
    const page = await env.ASSETS.fetch(new Request(new URL('/', request.url), request));
    return file(page, 'no-cache', connectSrc);
  }
  if (response.status >= 400) return file(response, 'no-store', connectSrc);
  return file(response, isHashedPath(path) ? IMMUTABLE : 'no-cache', connectSrc);
}
