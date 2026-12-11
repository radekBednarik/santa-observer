// Runtime map settings on Cloudflare (specs/018-cloudflare-workers data-model "Runtime
// settings"): read from the Worker's variables by their Compose names and checked with the
// same rules as docker/nginx/entrypoint.sh, so both targets accept exactly the same values.
import { RUNTIME_DEFAULTS, RUNTIME_SETTING_NAMES, type RuntimeSettings } from '@santa/core';

export type SettingsCheck = { readonly ok: true } | { readonly ok: false; readonly error: string };

/** A present variable wins, even when empty; an absent (or non-text) one takes the default. */
export function resolveSettings(env: Readonly<Record<string, unknown>>): RuntimeSettings {
  const settings = { ...RUNTIME_DEFAULTS };
  for (const name of RUNTIME_SETTING_NAMES) {
    const value = env[name];
    if (typeof value === 'string') settings[name] = value;
  }
  return Object.freeze(settings);
}

// The entrypoint refuses ", ', \, $ and [[:cntrl:]] (C0 controls and DEL).
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /["'\\$\u0000-\u001f\u007f]/;
// The entrypoint's pattern: [0-9] | 1[0-9] | 2[0-2].
const MAX_ZOOM = /^(?:[0-9]|1[0-9]|2[0-2])$/;

export function validateSettings(settings: RuntimeSettings): SettingsCheck {
  for (const name of RUNTIME_SETTING_NAMES) {
    const value = settings[name];
    if (FORBIDDEN.test(value)) {
      return {
        ok: false,
        error: `santa-observer: ${name} must not contain ", ', \\, $ or control characters: ${JSON.stringify(value)}`,
      };
    }
  }
  if (!MAX_ZOOM.test(settings.IMAGERY_MAX_ZOOM)) {
    return {
      ok: false,
      error: `santa-observer: IMAGERY_MAX_ZOOM must be an integer from 0 to 22: ${settings.IMAGERY_MAX_ZOOM}`,
    };
  }
  // On the Pi the value sits inside a quoted Nginx string; here it is spliced into the CSP
  // header, where ";" or "," would start another directive or header value.
  if (/[;,]/.test(settings.MAP_CONNECT_SRC)) {
    return {
      ok: false,
      error: `santa-observer: MAP_CONNECT_SRC must be space-separated origins without ";" or ",": ${settings.MAP_CONNECT_SRC}`,
    };
  }
  return { ok: true };
}

/**
 * The entrypoint's warning when the imagery origin is missing from MAP_CONNECT_SRC: the
 * satellite tiles would be blocked by the CSP, but the night map still works.
 */
export function imageryOriginWarning(settings: RuntimeSettings): string | undefined {
  if (settings.IMAGERY_URL === '') return undefined;
  const url = settings.IMAGERY_URL.toLowerCase();
  const origin = /^(https?:\/\/[^/]+)/.exec(url)?.[1] ?? url;
  const allowed = ` ${settings.MAP_CONNECT_SRC.toLowerCase()} `;
  if (allowed.includes(` ${origin} `) || allowed.includes(` ${origin}/ `)) return undefined;
  return `santa-observer: warning: MAP_CONNECT_SRC may not allow ${origin} (IMAGERY_URL); satellite imagery would be blocked`;
}
