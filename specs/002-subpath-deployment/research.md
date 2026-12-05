# Research: Sub-path Deployment With the App's Own Nginx

Design decisions after the user's clarifications (no shared proxy on the Pi; every app has its own
Nginx; Nginx replaces Caddy; HTTPS mode dropped).

## R1. Build-time base path vs. runtime-relative URLs

- **Decision**: Build the SPA with Vite's `base` set to `<BASE_PATH>/` (absolute), from a single
  `BASE_PATH` Compose build argument, default `/santa`.
- **Rationale**: Absolute asset URLs keep working for every URL under the prefix (reloads,
  unknown pages served by the SPA fallback, query strings). The image is built on the Pi
  (`docker compose up --build`), so a build-time value costs nothing. Vite rewrites `index.html`,
  the `new URL('../data/route.json', import.meta.url)` route asset and exposes
  `import.meta.env.BASE_URL` for runtime fetches.
- **Alternatives considered**: `base: './'` with relative fetches. Rejected: an unknown deep path
  such as `/santa/a/b` makes `./assets/x.js` resolve to `/santa/a/assets/x.js`, which the SPA
  fallback answers with HTML. Runtime `<base href>` injection. Rejected: a second source of truth.

## R2. Files on disk under the prefix (no stripping, no `alias`)

- **Decision**: The image copies the build to `/srv<BASE_PATH>/` (e.g. `/srv/santa/`) and Nginx
  uses `root /srv`. URLs map to files one to one.
- **Rationale**: Avoids `alias` (whose interaction with `try_files` is a known Nginx pitfall) and
  any rewrite; the browser and server see identical paths.

## R3. One source of truth for the prefix

- **Decision**: `BASE_PATH` lives in `.env` and is passed by `compose.yaml` only as a **build
  argument**; the Dockerfile reuses the same `ARG` for the build stage (Vite) and the runtime stage
  (`ENV BASE_PATH`, read by the Nginx template and the health check). Compose does not set it at
  run time.
- **Rationale**: The browser bundle and the server cannot disagree.

## R4. Validation of the prefix

- **Decision**: Pure function `resolveBasePath(raw)` in `apps/web/basePath.ts`, used by
  `vite.config.ts`. Returns `/santa/` style or throws an error naming `BASE_PATH` with an example.
  Rule `^(/[a-z0-9_-]+)+$`; unset or empty means `/santa`. The Docker build stage runs `vite build`,
  so an invalid value stops `docker compose build`.
- **Rationale**: One unit-tested validation (TDD on config parsing). The strict character set keeps
  the value safe to substitute into the Nginx configuration.

## R5. Nginx replaces Caddy (user decision)

- **Decision**: Runtime image `alpine:3.24` with Alpine's `nginx` (stable branch) and
  `gettext-envsubst` packages, running as a non-root user (uid 10001) on port 8080, arm64. Own
  `docker/nginx/nginx.conf` (pid, temp paths and rendered config in `/tmp`, error log to stderr,
  no access log). `docker/nginx/entrypoint.sh` rejects map settings containing `"`, `'`, `\` or `$`,
  renders `docker/nginx/default.conf.template` and `docker/nginx/security-headers.inc.template`
  into `/tmp/nginx` with `envsubst` limited to `BASE_PATH`, `TILES_URL`, `GLYPHS_URL`,
  `MAP_ATTRIBUTION` and `MAP_CONNECT_SRC` (Nginx's own `$variables` stay intact), then runs
  `nginx -e stderr`.
- **Why not `nginxinc/nginx-unprivileged`** (first choice): its nginx is pinned to the nginx.org
  build (`/etc/apk/world`), so `apk upgrade` cannot pick up fixes; in December 2026 it carried
  critical CVEs (nginx 1.30.6, brotli) that the CI scan rejects, while Alpine main already shipped
  nginx 1.30.8. Alpine's package also has fewer modules (no njs, geoip, xslt).
- **Mapping of the old Caddy behaviour**:
  - `GET P/api/time`: `return 200 '{"serverTimeMs": $santa_time_ms}'`, where a `map` turns
    `$msec` (`1798106400.123`) into whole milliseconds (`1798106400123`) by dropping the dot
    (`$msec` always has three decimals). `Cache-Control: no-store`.
  - `GET P/config.json`: `return 200` with the three env values substituted at start-up;
    `Cache-Control: no-cache`.
  - `GET P/healthz`: `return 200 "ok"`, `text/plain; charset=utf-8`.
  - `P/assets/`, `P/data/`: `try_files $uri =404`, `Cache-Control: public, max-age=31536000,
immutable`.
  - `P/` and anything else under it: `try_files $uri P/index.html`, `Cache-Control: no-cache`.
  - `= P` → `308 P/$is_args$args`; `= /` → `308 P/`; anything else → 404.
  - 404s: `error_page 404 @notfound` answering `404 Not Found` as `text/plain; charset=utf-8`,
    `Cache-Control: no-store`.
  - Security headers: one include file with `add_header … always`, included in every location
    (Nginx drops inherited `add_header`s when a location sets its own). Same CSP as before with
    `${MAP_CONNECT_SRC}`.
  - `server_tokens off` (header `Server: nginx`, no version), `absolute_redirect off`
    (host-relative `Location`), `access_log off` (no visitor data, as before), gzip for text types
    (Caddy also offered zstd; gzip is enough).
  - MIME: stock `mime.types` lacks `.mjs` (MapLibre's module worker); the Dockerfile adds `mjs` to
    the `application/javascript` line, which matters under `nosniff`.
- **Rationale**: One container, one config, matching how the Pi's other apps are set up.
- **Alternatives considered**: Nginx in front of Caddy (two containers, kept automatic HTTPS).
  Rejected by the user in favour of simplicity. Building a custom Nginx with zstd. Rejected: no
  need.

## R6. HTTPS mode dropped (user decision)

- **Decision**: Remove `SITE_ADDRESS`, `HTTPS_PORT`, the `caddy-data` volume, the Caddyfile and
  the README HTTPS section. Document that "Use my location" with the device position needs a
  secure page (works on the Pi itself), city search works everywhere, and how to remove the old
  volume (`docker volume rm santa-observer_caddy-data`).
- **Rationale**: Plain HTTP like the other apps; Nginx cannot issue certificates automatically.

## R7. Container hardening and health check

- **Decision**: Compose service `web`: `read_only: true`; tmpfs `/tmp` (pid, temp files, rendered
  configuration); `cap_drop: [ALL]`;
  `no-new-privileges`. Health check `wget -qO- "http://127.0.0.1:8080${BASE_PATH}/healthz"` in the
  Dockerfile and Compose (`$$` in Compose so the container shell expands it).
- **Rationale**: Principle V and FR-011, unchanged in spirit from the Caddy container.

## R8. End-to-end tests

- **Decision**: Playwright `baseURL` is the app URL including the prefix (default and CI
  `http://localhost:8080/santa/`). Specs navigate with relative URLs. `subpath.spec.ts` checks
  every same-origin request stays under the prefix during load and a view switch (SC-001), the
  root redirect, outside-prefix 404s and the health endpoint. The HTTP contract spec accepts
  `Server: nginx` (no version) or no header.
- **Rationale**: Runs the whole suite through the production container (FR-010, SC-002).

## R9. Load test script

- **Decision**: `scripts/loadtest.mjs --url` accepts the app URL with a path (for example
  `http://pi.local:8080/santa/`); requests are resolved against it.
