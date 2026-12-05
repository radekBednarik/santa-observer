---
description: 'Task list for sub-path deployment behind a shared reverse proxy'
---

# Tasks: Sub-path Deployment Behind a Shared Reverse Proxy

**Input**: Design documents from `/specs/002-subpath-deployment/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. The constitution requires TDD for config parsing (prefix validation) and an
e2e smoke test on the deployed stack; FR-010 requires e2e through the reverse proxy.

**Organization**: Tasks are grouped by user story. Paths are relative to the repository root.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)

## Phase 1: Setup

- [ ] T001 Add `basePath.test.ts` to the Vitest `include` list (keep `src/**/*.test.{ts,tsx}`) in apps/web/vitest.config.ts

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The single, validated prefix value used by the build and the dev server.

- [ ] T002 Write failing unit tests for `resolveBasePath(raw: string | undefined): string` in apps/web/basePath.test.ts: unset or empty returns `/santa/`; `/santa` returns `/santa/`; `/xmas`, `/a-b_c/d1` are accepted; must match `^(/[a-z0-9_-]+)+$`, so `santa`, `/santa/`, `/`, `/Santa`, `/a b`, `/a//b`, `/..`, `/a.b`, `/a?b` throw an `Error` whose message contains `BASE_PATH`, the bad value and the example `BASE_PATH=/santa`
- [ ] T003 Implement `resolveBasePath` and `DEFAULT_BASE_PATH = '/santa'` in apps/web/basePath.ts so T002 passes
- [ ] T004 Set Vite `base` from `resolveBasePath(process.env.BASE_PATH)` and make the `devApi()` middleware answer `<base>api/time` and `<base>config.json` (not the root paths) in apps/web/vite.config.ts

**Checkpoint**: `pnpm --filter @santa/web test` and `pnpm build` pass; `apps/web/dist/index.html` references `/santa/assets/...`.

---

## Phase 3: User Story 1 - Visitor opens Santa Observer at its own prefix (Priority: P1) MVP

**Goal**: The app loads fully at `http://<host>/santa/` through a reverse proxy, every own request
stays under `/santa/`, and neighbouring apps are untouched.

**Independent Test**: `docker compose -f compose.yaml -f compose.proxy.yaml up -d --build --wait`,
then `E2E_BASE_URL=http://localhost:8081/santa/ E2E_NEIGHBOUR_URL=http://localhost:8081/wizard/ pnpm e2e` passes.

### Tests for User Story 1

- [ ] T005 [P] [US1] Update unit tests that assert fetched URLs to expect `${import.meta.env.BASE_URL}config.json` and `${import.meta.env.BASE_URL}api/time` in apps/web/src/services/config.test.ts and apps/web/src/services/timeSync.test.ts (fail first where they assert literal root paths)
- [ ] T006 [US1] Change Playwright `baseURL` to the app URL with prefix (default `http://localhost:8080/santa/`, `E2E_BASE_URL` override; document that it must end with `/`) in apps/web/playwright.config.ts, and make every spec navigate and request relative to it (`page.goto('./')`, `request.get('api/time')`, `request.get('config.json')`, `request.get('healthz')`, `request.get('some/unknown/path')`, hashed-file paths resolved against the page URL) in apps/web/e2e/\*.spec.ts
- [ ] T007 [US1] Add HTTP-contract e2e checks from contracts/http-api.md to apps/web/e2e/http-contract.spec.ts: `GET <prefix>` (no slash) answers `308` with `Location: <prefix>/`, and `GET <prefix>?t=1` keeps `?t=1`; both with security headers; derive `<prefix>` from the `baseURL` pathname
- [ ] T008 [US1] Create apps/web/e2e/subpath.spec.ts: (a) record every request of a full load plus one 2D/3D view switch and assert every same-origin request path starts with the `baseURL` pathname (SC-001); (b) when `E2E_NEIGHBOUR_URL` is set, `GET` it and expect `200` (neighbour app untouched, US1 scenario 4); otherwise skip (b)

### Implementation for User Story 1

- [ ] T009 [P] [US1] Fetch `${import.meta.env.BASE_URL}config.json` in apps/web/src/services/config.ts and `${import.meta.env.BASE_URL}api/time` in apps/web/src/services/timeSync.ts
- [ ] T010 [P] [US1] Load the sleigh icon from `${import.meta.env.BASE_URL}icons/sleigh.svg` in apps/web/src/map/layers.ts
- [ ] T011 [US1] Route under the prefix in docker/web/Caddyfile (research R5): `@noslash path {$BASE_PATH}` → `redir {$BASE_PATH}/{?query} 308`; `handle_path {$BASE_PATH}/*` wrapping the existing `/api/time`, `/config.json`, `/healthz`, hashed-file and SPA handlers unchanged; `handle /` → `redir {$BASE_PATH}/ 308`; final `handle` → `error 404` (answered by the existing `handle_errors`); update the header comment
- [ ] T012 [US1] In docker/web/Dockerfile declare `ARG BASE_PATH=/santa` before the build stage's `pnpm --filter @santa/web build` (exported to it as env) and again in the runtime stage as `ENV BASE_PATH=$BASE_PATH`; health check `wget -qO- "http://127.0.0.1:8080${BASE_PATH}/healthz"`
- [ ] T013 [US1] In compose.yaml pass `BASE_PATH: ${BASE_PATH:-/santa}` only as a build arg (not as runtime environment, research R3) and change the health check to `wget -qO- "http://127.0.0.1:8080$${BASE_PATH}/healthz"` (escaped so the container shell expands it)
- [ ] T014 [P] [US1] Create docker/nginx/santa-observer.locations.template per contracts/nginx-location.md (`location = ${BASE_PATH}` → `return 308 ${BASE_PATH}/$is_args$args;`, `location ${BASE_PATH}/` → `proxy_pass ${SANTA_UPSTREAM};` with HTTP/1.1, `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`), with a header comment explaining how to render it by hand
- [ ] T015 [P] [US1] Create docker/nginx/default.conf.template: a test `server` on port 8080 that `include`s the rendered `santa-observer.locations`, serves a stand-in neighbour at `location /wizard/` (`return 200 "wizard\n"`) and `404` elsewhere
- [ ] T016 [US1] Create compose.proxy.yaml: service `proxy` from `nginxinc/nginx-unprivileged:alpine` (pinned minor tag), templates mounted read-only at `/etc/nginx/templates`, env `BASE_PATH: ${BASE_PATH:-/santa}` and `SANTA_UPSTREAM: http://web:8080`, `NGINX_ENVSUBST_FILTER` limiting substitution to `BASE_PATH|SANTA_UPSTREAM` so `$host` etc. stay intact, port `${PROXY_PORT:-8081}:8080`, `depends_on: web: condition: service_healthy`, health check, `cap_drop: [ALL]`, `no-new-privileges`
- [ ] T017 [US1] Run the e2e job through the proxy in .github/workflows/ci.yml: `docker compose -f compose.yaml -f compose.proxy.yaml up -d --build --wait`, `E2E_BASE_URL=http://localhost:8081/santa/`, `E2E_NEIGHBOUR_URL=http://localhost:8081/wizard/`, logs and `down` with both files; in the `image` job also scan the pinned Nginx image used by compose.proxy.yaml with `sh scripts/scan.sh <image>` (Principle IV)
- [ ] T018 [US1] Run the full e2e suite locally through the proxy (quickstart.md section 3) and fix any failures

**Checkpoint**: US1 complete; the app works at `/santa/` behind Nginx.

---

## Phase 4: User Story 2 - Owner configures the prefix and wires the proxy (Priority: P2)

**Goal**: One setting changes the prefix; documented, copy-ready proxy block.

**Independent Test**: quickstart.md sections 4 and 5 (alternate prefix `/xmas` works through the
proxy and `/santa/` is no longer routed; `BASE_PATH=santa` fails the build naming `BASE_PATH`).

- [ ] T019 [P] [US2] Document `BASE_PATH` (default `/santa`, rule, rebuild needed) in .env.example
- [ ] T020 [US2] Add a "Behind a shared reverse proxy" section to README.md: set `BASE_PATH` and a free `WEB_PORT`, render and paste docker/nginx/santa-observer.locations.template into the shared Nginx `server {}` (host Nginx: `SANTA_UPSTREAM=http://127.0.0.1:<WEB_PORT>`; containerised Nginx: the Pi's LAN IP or `host.docker.internal` with `extra_hosts: host-gateway`), `nginx -t` and reload, check `http://<pi-address>/santa/`; update URLs elsewhere in README (dev server `http://localhost:5173/santa/`, deploy, HTTPS mode, loadtest, `pnpm e2e`, `BASE_PATH` row in the configuration table) to include the prefix
- [ ] T021 [US2] Verify quickstart.md sections 4 and 5 by hand (alternate prefix and invalid prefix) and record the result in this task's notes

**Checkpoint**: US2 complete.

---

## Phase 5: User Story 3 - Direct access to the container port (Priority: P3)

**Goal**: Container root redirects to the prefix; outside paths 404; health check without proxy.

**Independent Test**: quickstart.md section 2 (`curl` checks against port 8080).

- [ ] T022 [US3] Add direct-port checks to apps/web/e2e/subpath.spec.ts using `E2E_DIRECT_URL` (default `http://localhost:8080`): `GET /` answers `308` with `Location: <prefix>/`; `GET /other` answers `404` `text/plain` with `Cache-Control: no-store` and security headers; `GET <prefix>/healthz` answers `ok`
- [ ] T023 [US3] Confirm `docker compose ps` reports `web` healthy with the prefixed health check (quickstart.md section 2)

**Checkpoint**: All stories complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T024 [P] Let `--url` in scripts/loadtest.mjs be an app URL with a path (for example `http://pi.local/santa/`, default `$LOADTEST_URL` or `http://localhost:8080/santa/`): resolve every request against it, keep the same-origin filter, update usage text and error message
- [ ] T025 [P] Add a note to specs/001-santa-observer-mvp/contracts/http-api.md that all paths are served under `BASE_PATH` since 002, linking specs/002-subpath-deployment/contracts/http-api.md
- [ ] T026 Run `pnpm format:check`, `pnpm verify`, `pnpm build` and `pnpm build:arm64`; fix any failure (SC-005: no new service is added to the app stack, so the idle memory budget is unchanged)
- [ ] T027 Independent review of the full diff (constitution per-task loop, max 3 rounds); fix confirmed issues

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1. US2 and US3 depend on US1 (they reuse its server routing and e2e
  setup) but not on each other. Polish last.
- Within US1: T005 before T009; T006–T008 before T018; T011–T013 before T016; T014–T016 before
  T017–T018.

### Parallel Opportunities

- T005, T009, T010, T014, T015 touch different files and can run in parallel.
- T019 can run alongside T020's research; T024 and T025 are independent.

## Implementation Strategy

- **MVP**: Phases 1–3 (US1). The app is then deployable at `/santa/` behind the Pi's Nginx.
- Then US2 (docs, configurability check) and US3 (direct-port behaviour), then polish.
- Review loop (constitution Development Workflow): every task that changes files is committed on
  its own and its diff gets an independent reviewer sub-agent given the task text, not the
  implementer's conclusions; fixes get a new review; at most 3 rounds per task, leftovers reported
  as follow-ups. Verification-only tasks (T018, T021, T023, T026) produce no diff to review.
