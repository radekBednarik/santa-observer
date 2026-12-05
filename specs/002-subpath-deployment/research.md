# Research: Sub-path Deployment Behind a Shared Reverse Proxy

No open NEEDS CLARIFICATION items remained after the spec; this file records the design
decisions and the alternatives weighed.

## R1. Build-time base path vs. runtime-relative URLs

- **Decision**: Build the SPA with Vite's `base` set to `<BASE_PATH>/` (absolute), from a single
  `BASE_PATH` Compose build argument, default `/santa`.
- **Rationale**: Absolute asset URLs keep working for every URL under the prefix (reloads,
  unknown pages served by the SPA fallback, query strings). The image is built on the Pi
  (`docker compose up --build`), so a build-time value costs nothing. Vite rewrites `index.html`,
  the `new URL('../data/route.json', import.meta.url)` route asset and exposes
  `import.meta.env.BASE_URL` for runtime fetches.
- **Alternatives considered**:
  - `base: './'` with relative fetches (one image for every prefix). Rejected: an unknown deep
    path such as `/santa/a/b` makes `./assets/x.js` resolve to `/santa/a/assets/x.js`, which the
    SPA fallback answers with HTML, so the page breaks; fixing that needs a `<base>` tag injected
    at runtime (Caddy templates), which is more moving parts than one build argument.
  - Runtime `<base href>` injection via Caddy `templates`. Rejected: adds templating to every page
    response and a second source of truth for asset URLs.

## R2. Prefix stripping: proxy or app

- **Decision**: The shared Nginx forwards the full path (`proxy_pass http://upstream;` with no
  URI part). Caddy mounts the app under `handle_path {$BASE_PATH}/*`, which strips the prefix
  internally so the existing handlers stay unchanged.
- **Rationale**: Browser and server see identical paths, so the app's own redirects
  (`/santa` → `/santa/`, root → prefix) produce correct, host-relative `Location` headers through
  the proxy. The app is also correct when opened directly on its port (CI, troubleshooting).
- **Alternatives considered**: Nginx strips the prefix (`proxy_pass http://upstream/;`).
  Rejected: the server then cannot redirect to the right place and every proxy must be set up
  with matching trailing-slash rules, a classic source of breakage.

## R3. One source of truth for the prefix

- **Decision**: `BASE_PATH` lives in `.env`, is passed by `compose.yaml` only as a **build
  argument**; the Dockerfile reuses the same `ARG` for the build stage (Vite) and sets it as
  `ENV BASE_PATH` in the runtime stage (Caddy, health check). Compose does not set it as a runtime
  environment variable.
- **Rationale**: The browser bundle and the server can never disagree (spec edge case).
- **Alternatives considered**: Separate build arg and runtime env. Rejected: two values that can
  drift.

## R4. Validation of the prefix

- **Decision**: A small pure function `resolveBasePath(raw)` in `apps/web/basePath.ts`, used by
  `vite.config.ts`. It returns the normalised base (`/santa/`) or throws an error naming
  `BASE_PATH` with a valid example. Rule: `^(/[a-z0-9_-]+)+$`. Unset or empty means `/santa`.
  The Docker build stage runs `vite build`, so an invalid value stops `docker compose build`.
- **Rationale**: One validation, unit-tested (TDD on config parsing, Principle III), covering dev,
  CI and Docker builds. The strict character set keeps the value safe to substitute into the
  Caddyfile and the Nginx snippet.
- **Alternatives considered**: Shell `case` check in the Dockerfile. Rejected: duplicate logic,
  not unit-tested.

## R5. Caddy routing under the prefix

- **Decision**:
  - `@noslash path {$BASE_PATH}` → `redir {$BASE_PATH}/{?query} 308`.
  - `handle_path {$BASE_PATH}/*` → the existing `/api/time`, `/config.json`, `/healthz`, hashed
    files and SPA fallback handlers, unchanged.
  - `handle /` → `redir {$BASE_PATH}/ 308` (container root).
  - `handle` (everything else) → `error 404`, answered by the existing `handle_errors`.
- **Rationale**: Minimal change; `{$VAR}` is substituted when the Caddyfile is parsed, so path
  matchers see a literal prefix. `{?query}` keeps the query string only when present. A
  path-only redirect target gives a host-relative `Location`, correct behind any proxy.
- **Alternatives considered**: `route` with `uri strip_prefix`. Equivalent but more verbose.

## R6. Health check

- **Decision**: `wget -qO- http://127.0.0.1:8080${BASE_PATH}/healthz` in both the Dockerfile
  `HEALTHCHECK` and the Compose `healthcheck` (shell form, so `BASE_PATH` from the image
  environment is expanded).
- **Rationale**: Every app path lives under the prefix (FR-004); the check needs no proxy (FR-008).

## R7. Nginx snippet and test proxy

- **Decision**: Ship `docker/nginx/santa-observer.locations.template`: an exact
  `location = ${BASE_PATH}` (redirect to the slash form) and `location ${BASE_PATH}/` with
  `proxy_pass ${SANTA_UPSTREAM};`, `Host`, `X-Forwarded-*` headers. CI uses it unchanged through
  the official Nginx image's `envsubst` templates, wrapped by a test-only `default.conf.template`
  that also serves a stand-in neighbour app at `/wizard/`. A Compose overlay
  `compose.proxy.yaml` adds that `proxy` service (unprivileged Nginx image).
- **Rationale**: The file the owner copies is exactly the file CI tests. The overlay is not part of
  the production stack (no new production component, Principle VI), and the neighbour stand-in
  lets CI prove the prefix does not swallow other apps' paths (US1 scenario 4).
- **Alternatives considered**: Hand-written docs only. Rejected: untested config rots.
  Adding Nginx to the production `compose.yaml`. Rejected: the Pi already has a shared proxy; a
  second one would fight over port 80.
- **Image**: `nginxinc/nginx-unprivileged:alpine` (official, maintained, runs as non-root,
  listens on 8080). Test and example only (not in the shipped image), but it can run on the Pi as an example, so CI scans it with `scripts/scan.sh` like the app image.

## R8. End-to-end tests through the proxy

- **Decision**: Playwright `baseURL` becomes the app URL including the prefix
  (default `http://localhost:8080/santa/`; CI: `http://localhost:8081/santa/` through the proxy).
  Specs navigate with relative URLs (`./`, `api/time`). A new `subpath.spec.ts` checks:
  every same-origin request stays under the prefix during load and a view switch (SC-001), the
  no-slash redirect, the container root redirect and outside-prefix 404 (direct port,
  `E2E_DIRECT_URL`, default `http://localhost:8080`), and the neighbour app when
  `E2E_NEIGHBOUR_URL` is set.
- **Rationale**: Runs the whole suite the way the Pi serves the app (FR-010, SC-002).

## R9. Load test script

- **Decision**: `scripts/loadtest.mjs --url` accepts the app URL with a path (for example
  `http://pi.local/santa/`); requests are resolved against it instead of the origin.
- **Rationale**: Keeps the existing deployment check usable under the prefix.
