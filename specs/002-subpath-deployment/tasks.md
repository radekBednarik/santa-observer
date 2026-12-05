---
description: 'Task list for sub-path deployment with the app''s own Nginx'
---

# Tasks: Sub-path Deployment With the App's Own Nginx

**Input**: Design documents from `/specs/002-subpath-deployment/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. The constitution requires TDD for config parsing (prefix validation) and an
e2e smoke test on the deployed stack; FR-010 requires e2e through the app's Nginx.

**History**: The first plan assumed a shared reverse proxy on the Pi (Caddy behind a shared Nginx).
The user then clarified that every app has its own Nginx and decided that Nginx replaces Caddy and
the HTTPS mode is dropped. Tasks that only served the first design are marked _superseded_ and
replaced by the tasks in Phase 3b.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)

## Phase 1: Setup

- [x] T001 Add `basePath.test.ts` to the Vitest `include` list (keep `src/**/*.test.{ts,tsx}`) in apps/web/vitest.config.ts

---

## Phase 2: Foundational (blocking prerequisites)

- [x] T002 Write failing unit tests for `resolveBasePath(raw: string | undefined): string` in apps/web/basePath.test.ts: unset or empty returns `/santa/`; `/santa` returns `/santa/`; `/xmas`, `/a-b_c/d1` are accepted; must match `^(/[a-z0-9_-]+)+$`, so `santa`, `/santa/`, `/`, `/Santa`, `/a b`, `/a//b`, `/..`, `/a.b`, `/a?b` throw an `Error` whose message contains `BASE_PATH`, the bad value and the example `BASE_PATH=/santa`
- [x] T003 Implement `resolveBasePath` and `DEFAULT_BASE_PATH = '/santa'` in apps/web/basePath.ts so T002 passes
- [x] T004 Set Vite `base` from `resolveBasePath(process.env.BASE_PATH)` and make the `devApi()` middleware answer `<base>api/time` and `<base>config.json` in apps/web/vite.config.ts

---

## Phase 3: User Story 1 - Visitor opens Santa Observer at its own prefix (Priority: P1) MVP

**Goal**: The app loads fully at `http://<host>:<WEB_PORT>/santa/` from its own Nginx, every own
request stays under `/santa/`.

**Independent Test**: `docker compose up -d --build --wait`, then `pnpm e2e` passes.

### Tests for User Story 1

- [x] T005 [P] [US1] Unit tests expect requests under the base URL (stubbed to `/test-base/` in apps/web/vitest.setup.ts) in apps/web/src/services/config.test.ts, apps/web/src/services/timeSync.test.ts and apps/web/src/map/layers.test.ts
- [x] T006 [US1] Playwright `baseURL` includes the prefix (default `http://localhost:8080/santa/`) in apps/web/playwright.config.ts; every spec in apps/web/e2e/ navigates and requests relative to it
- [x] T007 [US1] HTTP-contract e2e: `GET <prefix>` and `GET <prefix>?t=1` answer `308` with host-relative `Location` and security headers, in apps/web/e2e/http-contract.spec.ts
- [x] T008 [US1] apps/web/e2e/subpath.spec.ts: every same-origin request of a full load plus a 2D/3D switch stays under the prefix (SC-001)

### Implementation for User Story 1

- [x] T009 [P] [US1] Fetch `${import.meta.env.BASE_URL}config.json` in apps/web/src/services/config.ts and `${import.meta.env.BASE_URL}api/time` in apps/web/src/services/timeSync.ts
- [x] T010 [P] [US1] Load the sleigh icon from `${import.meta.env.BASE_URL}icons/sleigh.svg` in apps/web/src/map/layers.ts
- [x] T011 [US1] _Superseded by T028-T030_ (Caddy prefix routing in docker/web/Caddyfile)
- [x] T012 [US1] `ARG BASE_PATH=/santa` in both stages of docker/web/Dockerfile, build stage passes it to Vite, prefixed health check (runtime stage reworked in T029)
- [x] T013 [US1] compose.yaml passes `BASE_PATH: ${BASE_PATH:-/santa}` only as a build arg; health check `$${BASE_PATH}/healthz` (service reworked in T031)
- [x] T014 [US1] _Superseded_ (shared-proxy snippet docker/nginx/santa-observer.locations.template; removed in T032)
- [x] T015 [US1] _Superseded_ (test proxy server with /wizard/ stand-in; removed in T032)
- [x] T016 [US1] _Superseded_ (compose.proxy.yaml overlay; removed in T032)
- [x] T017 [US1] _Superseded by T034_ (CI e2e through the overlay)
- [x] T018 [US1] _Superseded by T036_ (e2e run through the overlay)

### Phase 3b: Rework after clarification (own Nginx replaces Caddy, HTTPS dropped)

- [x] T028 [US1] Create docker/nginx/security-headers.inc.template: `add_header … always` for `Content-Security-Policy` (exactly the 001 policy with `${MAP_CONNECT_SRC}` in `connect-src`), `X-Content-Type-Options nosniff`, `Referrer-Policy strict-origin-when-cross-origin`, `Permissions-Policy "geolocation=(self)"`
- [x] T029 [US1] Create docker/nginx/default.conf.template per research R5: `map $msec $santa_time_ms` (drop the dot); `server` on 8080 (IPv4 and IPv6) with `root /srv`, `server_tokens off`, `absolute_redirect off`, `access_log off`, gzip for text/css/javascript/json/svg/plain, `error_page 404 @notfound`; locations `= ${BASE_PATH}` (308 to slash form with `$is_args$args`), `= /` (308 to `${BASE_PATH}/`), `= ${BASE_PATH}/api/time` (`no-store`, JSON), `= ${BASE_PATH}/config.json` (`no-cache`, JSON with `${TILES_URL}`, `${GLYPHS_URL}`, `${MAP_ATTRIBUTION}`), `= ${BASE_PATH}/healthz` (`ok`, text/plain), `^~ ${BASE_PATH}/assets/` and `^~ ${BASE_PATH}/data/` (`try_files $uri =404`, immutable), `${BASE_PATH}/` (`try_files $uri ${BASE_PATH}/index.html`, `no-cache`), `/` (404), `@notfound` (`404 Not Found`, text/plain, `no-store`); every location includes the security headers
- [x] T030 [US1] Switch the runtime stage of docker/web/Dockerfile to `nginxinc/nginx-unprivileged:1.30-alpine`: copy the build to `/srv${BASE_PATH}/`, the templates to `/etc/nginx/templates/`, add `mjs` to the `application/javascript` line of `/etc/nginx/mime.types`, `ENV` defaults for the map settings, `BASE_PATH` and `NGINX_ENVSUBST_FILTER='^(BASE_PATH|TILES_URL|GLYPHS_URL|MAP_ATTRIBUTION|MAP_CONNECT_SRC)$'`, `USER 101`, `EXPOSE 8080`, prefixed health check; delete docker/web/Caddyfile
- [x] T031 [US1] Rework compose.yaml: one port `${WEB_PORT:-8080}:8080`; drop `SITE_ADDRESS`, `HTTPS_PORT` and the `caddy-data` volume; `read_only`, tmpfs `/tmp` and `/etc/nginx/conf.d:uid=101,gid=101,mode=0755`, `cap_drop: [ALL]`, `no-new-privileges`; keep the prefixed health check
- [x] T032 [US1] Remove compose.proxy.yaml and docker/nginx/santa-observer.locations.template
- [x] T033 [US1] Update e2e for the single Nginx container: apps/web/e2e/http-contract.spec.ts accepts `Server: nginx` (no version) or none; apps/web/e2e/subpath.spec.ts checks root redirect, outside-prefix 404 (`text/plain`, `no-store`, security headers) and health via the `baseURL` origin (drop `E2E_DIRECT_URL` and `E2E_NEIGHBOUR_URL`); assert `.mjs` worker is served as JavaScript in the contract spec
- [x] T034 [US1] .github/workflows/ci.yml: e2e on plain `docker compose up -d --build --wait` with the default `baseURL`; remove the overlay and the separate proxy-image scan
- [x] T035 [US1] Update apps/web/vite.config.ts comments ("Caddy endpoints") and any other Caddy references in code comments (apps/web/src, scripts)
- [x] T036 [US1] Run the full e2e suite against the rebuilt stack (quickstart.md sections 2-3) and fix failures

**Checkpoint**: US1 complete.

---

## Phase 4: User Story 2 - Owner configures the prefix and port (Priority: P2)

**Independent Test**: quickstart.md sections 4 and 5.

- [x] T019 [P] [US2] Document `BASE_PATH` in .env.example (reworked in T037)
- [x] T020 [US2] _Superseded by T038_ (README shared-proxy section)
- [x] T037 [P] [US2] .env.example: `BASE_PATH`, `WEB_PORT` (free port, convention `<IP>:<port>/santa/`); remove `SITE_ADDRESS`/`HTTPS_PORT`; map settings must not contain `"`, `'`, `\` or `$`
- [x] T038 [US2] README.md: replace the shared-proxy and HTTPS sections with: the app's own Nginx at `http://<pi-address>:<WEB_PORT>/santa/`, choosing a free port and prefix, "Use my location" needs a secure page (works on the Pi; city search elsewhere), removing the old `caddy-data` volume; update the configuration table, dev URL, `pnpm e2e`, loadtest URL and every Caddy mention
- [x] T021 [US2] Verify quickstart.md sections 4 and 5 by hand (alternate prefix and port, invalid prefix)

---

## Phase 5: User Story 3 - Opening the bare port leads to the app (Priority: P3)

- [x] T022 [US3] _Reworked in T033_ (direct-port checks)
- [x] T023 [US3] Confirm `docker compose ps` reports `web` healthy with the prefixed health check

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T024 [P] `--url` in scripts/loadtest.mjs accepts the app URL with a path
- [x] T025 [P] Note in specs/001-santa-observer-mvp/contracts/http-api.md pointing at the 002 delta
- [x] T039 [P] Extend the note in specs/001-santa-observer-mvp/contracts/http-api.md: server is Nginx since 002, HTTPS mode removed
- [x] T026 Run `pnpm format:check`, `pnpm verify`, `pnpm build`, `pnpm build:arm64`, `pnpm scan`, and a short load test; check idle memory with `docker stats` (SC-005)
- [x] T040 Replace the `nginxinc/nginx-unprivileged` runtime with `alpine:3.24` + Alpine `nginx` (critical CVEs pinned in the nginx.org image), own docker/nginx/nginx.conf and docker/nginx/entrypoint.sh (envsubst into /tmp/nginx, rejects `"`, `'`, `\`, `$` in values), single `/tmp` tmpfs in compose.yaml
- [x] T041 Review follow-ups: IPv4-only listen, server-level security headers, no `always` on immutable Cache-Control, `BASE_PATH` build arg in `build:arm64` and CI, loadtest rejects a bare origin, App.test config stub under the base URL, README nits
- [x] T027 Independent review of each task's diff (constitution loop, max 3 rounds per task); fix confirmed issues

---

## Dependencies & Execution Order

- Phases 1-2 done. T028-T030 before T031; T031-T032 before T033-T036; T037-T038 after T030.
- US2/US3 checks after T036. Polish last.

## Implementation Strategy

- **MVP**: Phase 3 with 3b: the app served by its own Nginx at `/santa/`.
- Review loop (constitution Development Workflow): every task that changes files is committed on
  its own and its diff gets an independent reviewer sub-agent given the task text, not the
  implementer's conclusions; fixes get a new review; at most 3 rounds per task, leftovers reported
  as follow-ups. Verification-only tasks (T021, T023, T026, T036) produce no diff to review.

## Phase 7: Convergence

- [x] T042 Update the title and notes of specs/002-subpath-deployment/checklists/requirements.md to the own-Nginx design (no shared proxy; Nginx replaces Caddy; HTTPS dropped) per spec Clarification/Decision (partial)
