# Data Model: Cloudflare Workers Deployment

No stored data. Three small value types, shared by both deployment targets.

## Deployment target

| Target     | URL prefix (`BASE_PATH`)                   | Built by                                 | Settings come from                    |
| ---------- | ------------------------------------------ | ---------------------------------------- | ------------------------------------- |
| Pi         | `/santa` default; `^(/[a-z0-9_-]+)+$`; `/` refused | `docker compose up -d --build`   | `.env` / environment (entrypoint)     |
| Cloudflare | always `/`                                 | `pnpm cf:build` (Workers Builds deploy command) | Worker env (dashboard), else defaults |

`resolveBasePath(raw)`: `undefined`/`''` → `/santa/`; `/` → `/`; a valid prefix → prefix + `/`;
anything else throws (unchanged message, now also listing `/`).

## Runtime settings

One record, keyed by the Compose variable names. Defaults live in
`packages/santa-core/src/deploy/runtimeDefaults.ts` and must equal `compose.yaml` and
`docker/web/Dockerfile` (drift test).

| Variable                   | Default                                                    | `config.json` key        |
| -------------------------- | ---------------------------------------------------------- | ------------------------ |
| `TILES_URL`                | `https://tiles.openfreemap.org/planet`                     | `tilesUrl`               |
| `GLYPHS_URL`               | `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf` | `glyphsUrl`           |
| `MAP_ATTRIBUTION`          | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap`       | `attribution`            |
| `IMAGERY_URL`              | EOX s2cloudless-2024 WMTS template                         | `imageryUrl`             |
| `IMAGERY_ATTRIBUTION`      | `Sentinel-2 cloudless by EOX IT Services GmbH (...)`       | `imageryAttribution`     |
| `IMAGERY_MAX_ZOOM`         | `14`                                                       | `imageryMaxZoom` (number)|
| `NIGHT_LIGHTS_URL`         | `''` (bundled image)                                       | `nightLightsUrl`         |
| `NIGHT_LIGHTS_ATTRIBUTION` | `''`                                                       | `nightLightsAttribution` |
| `MAP_CONNECT_SRC`          | `https://tiles.openfreemap.org https://tiles.maps.eox.at`  | (CSP `connect-src` only) |

**Resolution (Worker)**: a variable present in the env (even empty) wins; an absent one takes the
default.

**Validation** (same as `docker/nginx/entrypoint.sh`), result `{ ok: true, settings } |
{ ok: false, error }` where `error` names the first bad variable:

- no `"`, `'`, `\`, `$` or control characters in any value;
- `IMAGERY_MAX_ZOOM` is `0`-`9`, `1x` or `20`-`22` (the entrypoint's pattern);
- `MAP_CONNECT_SRC` has no `;` or `,`.

Warning only (logged, not an error): the `IMAGERY_URL` origin is missing from `MAP_CONNECT_SRC`.

## Security headers

Built by one function from `MAP_CONNECT_SRC`, identical to
`docker/nginx/security-headers.inc.template`:

- `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; connect-src 'self' blob: <MAP_CONNECT_SRC>; font-src 'self'; frame-ancestors 'none'; base-uri 'self'`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(self)`
