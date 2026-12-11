import { describe, expect, it } from 'vitest';
import { RUNTIME_DEFAULTS } from '@santa/core';
import { securityHeaders } from '../src/headers.ts';
import { headersFile } from '../scripts/write-headers.ts';

/** Parse a Cloudflare `_headers` file into rule → headers. */
function parse(text: string): Record<string, Record<string, string>> {
  const rules: Record<string, Record<string, string>> = {};
  let current: Record<string, string> | undefined;
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = {};
      rules[line] = current;
      continue;
    }
    const [name, ...value] = line.trim().split(': ');
    current![name!] = value.join(': ');
  }
  return rules;
}

describe('headersFile', () => {
  it('has rules for the hashed assets and the route data only', () => {
    expect(Object.keys(parse(headersFile()))).toEqual(['/assets/*', '/data/*']);
  });

  it('gives both the security headers (default CSP) and the immutable cache rule', () => {
    const expected = {
      ...securityHeaders(RUNTIME_DEFAULTS.MAP_CONNECT_SRC),
      'Cache-Control': 'public, max-age=31536000, immutable',
    };
    for (const headers of Object.values(parse(headersFile()))) {
      expect(headers).toEqual(expected);
    }
  });

  it('keeps every line within the 2,000-character limit', () => {
    for (const line of headersFile().split('\n')) expect(line.length).toBeLessThanOrEqual(2000);
  });
});
