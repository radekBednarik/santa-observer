# HTTP Contract: Santa Observer web server

> Since 002, every path below is served under the URL prefix `BASE_PATH` (default `/santa`), e.g.
> `/santa/api/time`; see [002 HTTP contract delta](../../002-subpath-deployment/contracts/http-api.md).
> Since 002 the server is Nginx (not Caddy) and the HTTPS mode (`SITE_ADDRESS`, `HTTPS_PORT`) is
> removed; the delta lists every difference.

Single origin, served by the `web` container (Caddy). No authentication, no cookies, no
personal data (FR-020, FR-030). All JSON responses are UTF-8.

## `GET /api/time`

Trusted time reference for the client clock (FR-006).

- **200** `application/json`, `Cache-Control: no-store`

```json
{ "serverTimeMs": 1798106400123 }
```

- `serverTimeMs`: integer, UTC epoch milliseconds at the moment of responding.
- Clients estimate offset as `serverTimeMs + rtt / 2 - deviceNow`, taking the sample with the
  lowest round-trip time out of 3.

## `GET /config.json`

Runtime configuration rendered from environment variables (Constitution Principle V).

- **200** `application/json`, `Cache-Control: no-cache`

```json
{
  "tilesUrl": "https://tiles.openfreemap.org/planet",
  "glyphsUrl": "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  "attribution": "OpenFreeMap © OpenMapTiles Data from OpenStreetMap"
}
```

| Env var | Default | Meaning |
|---------|---------|---------|
| `TILES_URL` | OpenFreeMap planet TileJSON | Vector tile source (OpenMapTiles schema) |
| `GLYPHS_URL` | OpenFreeMap fonts | Font glyph endpoint |
| `MAP_ATTRIBUTION` | OpenFreeMap / OSM credit | Shown in the map attribution control (FR-021) |
| `MAP_CONNECT_SRC` | `https://tiles.openfreemap.org` | Space-separated tile and glyph origins allowed by the CSP `connect-src` |
| `SITE_ADDRESS` | `:8080` | `:8080` serves plain HTTP. A hostname serves HTTPS on container port 8443, and HTTP on 8080 answers with a `308` redirect to `https://<host><path>` (path and query kept) |

Missing or invalid config (including empty strings): the client uses the built-in defaults above,
field by field. Env values are substituted verbatim, so they must not contain `"` or `\`.

## `GET /data/route.json`

The validated route ([route.schema.json](route.schema.json)). Static file with a content
hash in its name in production builds (`/data/route.<hash>.json`) so it can be cached as
`immutable`.

## `GET /healthz`

- **200** `text/plain` body `ok`. Used by the container health check.

## `GET /*`

Single-page app. Unknown paths return `index.html` (SPA fallback). Static assets are served
with long-lived cache headers. Security headers on every response:
`Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'
'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:;
connect-src 'self' <MAP_CONNECT_SRC>; font-src 'self'; frame-ancestors 'none';
base-uri 'self'` (MapLibre needs `blob:` workers and `data:`/`blob:` images),
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy: geolocation=(self)`. The one exception is Caddy's automatic HTTP-to-HTTPS
redirect in HTTPS mode, an empty `308` response without these headers.
