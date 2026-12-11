import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RUNTIME_DEFAULTS } from '@santa/core';
import { securityHeaders } from '../src/headers.ts';

/** The Pi's header template, rendered the way the entrypoint's envsubst does. */
function piHeaders(connectSrc: string): Record<string, string> {
  const template = readFileSync(
    new URL('../../../docker/nginx/security-headers.inc.template', import.meta.url),
    'utf8',
  );
  const headers: Record<string, string> = {};
  for (const match of template.matchAll(/^add_header (\S+) "(.*)" always;$/gm)) {
    headers[match[1]!] = match[2]!.replace('${MAP_CONNECT_SRC}', connectSrc);
  }
  return headers;
}

describe('securityHeaders', () => {
  it('equals the Pi headers for the default origins', () => {
    expect(securityHeaders(RUNTIME_DEFAULTS.MAP_CONNECT_SRC)).toEqual(
      piHeaders(RUNTIME_DEFAULTS.MAP_CONNECT_SRC),
    );
  });

  it('puts the given origins into connect-src', () => {
    const csp = securityHeaders('https://a.example https://b.example')['Content-Security-Policy'];
    expect(csp).toContain("connect-src 'self' blob: https://a.example https://b.example; font-src");
  });

  it('sends all four headers', () => {
    expect(Object.keys(securityHeaders('')).sort()).toEqual([
      'Content-Security-Policy',
      'Permissions-Policy',
      'Referrer-Policy',
      'X-Content-Type-Options',
    ]);
  });
});
