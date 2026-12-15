// Guards the routing in wrangler.jsonc (specs/018-cloudflare-workers research R2): which
// requests skip the Worker decides which responses get the deployment's own CSP.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface WranglerConfig {
  name: string;
  keep_vars: boolean;
  vars?: unknown;
  assets: { directory: string; not_found_handling: string; run_worker_first: string[] };
}

function config(): WranglerConfig {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(text) as WranglerConfig;
}

describe('wrangler.jsonc', () => {
  it('runs the Worker first for everything but the listed hashed files', () => {
    const patterns = config().assets.run_worker_first;
    expect(patterns[0]).toBe('/*');
    for (const pattern of patterns.slice(1)) {
      expect(pattern).toMatch(/^!\/(?:assets\/\*\.[a-z0-9]+|data\/\*)$/);
    }
  });

  it("never skips the Worker for the map's web worker (.mjs): its CSP governs tile fetches", () => {
    const skipped = config()
      .assets.run_worker_first.filter((p) => p.startsWith('!'))
      .map((p) => p.slice(1));
    expect(skipped).not.toContain('/assets/*');
    expect(skipped).not.toContain('/assets/*.mjs');
  });

  it('serves the landmark photos without the Worker (specs/021): one metered call each otherwise', () => {
    expect(config().assets.run_worker_first).toContain('!/assets/*.webp');
  });

  it('leaves the fallback to the Worker and keeps dashboard variables', () => {
    const { assets, keep_vars, vars } = config();
    expect(assets.not_found_handling).toBe('none');
    expect(keep_vars).toBe(true);
    expect(vars).toBeUndefined();
  });
});
