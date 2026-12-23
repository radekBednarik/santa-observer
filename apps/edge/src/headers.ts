// Security headers on Cloudflare, identical to docker/nginx/security-headers.inc.template
// (specs/018-cloudflare-workers data-model "Security headers").

/** The four security headers, with MAP_CONNECT_SRC's origins in the CSP's connect-src. */
export function securityHeaders(connectSrc: string): Readonly<Record<string, string>> {
  return {
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; " +
      `connect-src 'self' blob: ${connectSrc}; font-src 'self'; media-src 'self' blob:; ` +
      "frame-ancestors 'none'; base-uri 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(self)',
  };
}
