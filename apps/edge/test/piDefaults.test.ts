// The Pi files cannot import TypeScript, so they repeat the shared defaults; this keeps all
// three in step (specs/018-cloudflare-workers FR-008: same defaults on both targets).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RUNTIME_DEFAULTS, RUNTIME_SETTING_NAMES } from '@santa/core';

function repoFile(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

/** `NAME: ${NAME:-default}` entries of compose.yaml's environment block. */
function composeDefaults(): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const match of repoFile('compose.yaml').matchAll(/^\s+(\w+): \$\{(\w+):-(.*)\}$/gm)) {
    if (match[1] === match[2]) defaults[match[1]!] = match[3]!;
  }
  return defaults;
}

/** `NAME="value"` entries of the Dockerfile's ENV instruction. */
function dockerfileDefaults(): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const match of repoFile('docker/web/Dockerfile').matchAll(/^\s*(?:ENV )?(\w+)="(.*)"/gm)) {
    defaults[match[1]!] = match[2]!;
  }
  return defaults;
}

describe('Pi defaults', () => {
  it.each(RUNTIME_SETTING_NAMES)('compose.yaml defaults %s to the shared value', (name) => {
    expect(composeDefaults()[name]).toBe(RUNTIME_DEFAULTS[name]);
  });

  it.each(RUNTIME_SETTING_NAMES)('the Dockerfile defaults %s to the shared value', (name) => {
    expect(dockerfileDefaults()[name]).toBe(RUNTIME_DEFAULTS[name]);
  });
});
