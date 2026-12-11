# Tasks: Cloudflare Workers Deployment

**Input**: Design documents from `/specs/018-cloudflare-workers/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/http-api.md, quickstart.md

**Tests**: Required for the HTTP contract, settings validation, headers and `resolveBasePath`
(Constitution III, TDD: write the test, see it fail, then implement).

## Format: `[ID] [P?] [Story] Description`

**Review**: after each phase, an independent reviewer sub-agent reviews that phase's diff with the
task context (max 3 rounds). Reviewers must not run Playwright while a suite runs.

## Phase 1: Setup

- [X] T001 Amend `.specify/memory/constitution.md` to 1.2.0 (FR-016) with a Sync Impact Report: Principle V names the Pi + Compose as primary target and Cloudflare Workers (static assets + Worker) as a second supported target whose responses must match the Pi's HTTP contract; container rules scoped to the Pi image; Technology section mentions the edge Worker; merge gates add the `edge` CI job
- [X] T002 Scaffold `apps/edge` as workspace package `@santa/edge` (private, `type: module`): `package.json` with scripts `test` (`vitest run`), `lint` (`eslint .`), `typecheck` (`tsc --noEmit`), `write-headers` (`node scripts/write-headers.ts`); `tsconfig.json` extending `../../tsconfig.base.json` with `lib: ["ES2022", "WebWorker"]` (Fetch API types for `src/`) and `types: ["node"]` only where tests/scripts need `node:fs` (add `@types/node` dev dependency; include `src`, `test`, `scripts`, `vitest.config.ts`); `vitest.config.ts` like `packages/santa-core/vitest.config.ts` but including `test/**/*.test.ts`; dependency `@santa/core: workspace:*`; make sure root `eslint.config.js` covers it
- [X] T003 Add `wrangler` as a dev dependency of `apps/edge` with `pnpm --filter @santa/edge add -D wrangler@<version>` choosing a version older than the pnpm `minimumReleaseAge` policy (never commit a `minimumReleaseAgeExclude` entry); add to `pnpm-workspace.yaml` `allowBuilds` only the packages the install reports as needing build approval (e.g. `workerd`, `esbuild`); check `pnpm audit --audit-level=critical` passes

## Phase 2: Foundational (blocking)

- [X] T004 [P] Tests first in `packages/santa-core/src/deploy/runtimeDefaults.test.ts`, then create `packages/santa-core/src/deploy/runtimeDefaults.ts`: `RUNTIME_DEFAULTS` (frozen, keyed by env names `TILES_URL`, `GLYPHS_URL`, `MAP_ATTRIBUTION`, `IMAGERY_URL`, `IMAGERY_ATTRIBUTION`, `IMAGERY_MAX_ZOOM` = `'14'`, `NIGHT_LIGHTS_URL` = `''`, `NIGHT_LIGHTS_ATTRIBUTION` = `''`, `MAP_CONNECT_SRC` = `'https://tiles.openfreemap.org https://tiles.maps.eox.at'`) with the exact values of `compose.yaml`; `RUNTIME_SETTING_NAMES`; export from `packages/santa-core/src/index.ts`; replace `DEFAULT_CONFIG` in `apps/web/vite.config.ts` with these defaults (same dev-server output; `imageryMaxZoom` stays a number in the dev JSON)
- [X] T005 [P] Tests first in `apps/web/basePath.test.ts` (`resolveBasePath('/') === '/'`; `'//'`, `'/santa/'`, `'santa'` still throw; error message mentions `/`), then allow `/` in `apps/web/basePath.ts` (data-model "Deployment target")
- [X] T006 [P] Tests first in `apps/edge/test/settings.test.ts`, then `apps/edge/src/settings.ts`: `resolveSettings(env)` (a present variable, even `''`, wins; absent → `RUNTIME_DEFAULTS`); `validateSettings(settings)` → `{ ok: true } | { ok: false, error }` with the entrypoint.sh rules quoted: "no `"`, `'`, `\`, `$` or control characters in any value"; "`IMAGERY_MAX_ZOOM` is `0`-`9`, `1x` or `20`-`22`"; "`MAP_CONNECT_SRC` has no `;` or `,`"; error text `santa-observer: <NAME> ...` like the entrypoint; `imageryOriginWarning(settings)` returns the warning text when the `IMAGERY_URL` origin (lower-cased) is not in `MAP_CONNECT_SRC`, else `undefined`
- [X] T007 [P] Tests first in `apps/edge/test/headers.test.ts`, then `apps/edge/src/headers.ts`: `securityHeaders(connectSrc)` returning the four headers exactly as `docker/nginx/security-headers.inc.template` (data-model "Security headers"); test that the CSP for the defaults equals the string the Pi renders

**Checkpoint**: shared defaults, root prefix and header/settings building blocks exist.

## Phase 3: User Story 1 – Publish on Cloudflare from GitHub (P1) MVP

**Goal**: the app served at the root by the Worker with the Nginx contract. **Independent test**:
`pnpm cf:dev` then the smoke and contract e2e specs pass at `http://localhost:8787/`.

- [X] T008 [US1] Tests first in `apps/edge/test/handler.test.ts` with a fake `ASSETS` (map of path → body/content type, 404 otherwise), one test per contract row of `contracts/http-api.md`: `/api/time` (200, JSON `{serverTimeMs}` integer, `no-store`); `/config.json` (200, 8 keys in Nginx order, `imageryMaxZoom` number, `no-cache`); `/healthz` (`text/plain; charset=utf-8`, `ok`); `POST` to each → 405 with `Allow: GET, HEAD`, `no-store`; `HEAD` = same status and headers, no body; existing unhashed file → `no-cache`; unknown path → `index.html` 200 `no-cache`; missing `/assets/x.js` and `/data/x.json` → 404 `text/plain; charset=utf-8` `404 Not Found` `no-store`; every response has the four security headers
- [X] T009 [US1] Implement `apps/edge/src/handler.ts` (`handle(request, env)`, plan "Handler order") and `apps/edge/src/index.ts` (`export default { fetch: handle }` with an `Env` type: the settings as optional strings plus `ASSETS: { fetch(request: Request): Promise<Response> }`); make T008 pass
- [X] T010 [US1] Tests first in `apps/edge/test/writeHeaders.test.ts`, then `apps/edge/scripts/write-headers.ts`: exported `headersFile()` returning the `_headers` text with rules `/assets/*` and `/data/*`, each with the four security headers (CSP from `RUNTIME_DEFAULTS.MAP_CONNECT_SRC`) and `Cache-Control: public, max-age=31536000, immutable`; the script writes it to `apps/web/dist/_headers` and fails if `apps/web/dist/index.html` is missing (research R3)
- [X] T011 [US1] Create `apps/edge/wrangler.jsonc` (research R1, R2, R5): `$schema` `./node_modules/wrangler/config-schema.json`, `name` `santa-observer`, `main` `src/index.ts`, `compatibility_date` `2026-12-11`, `assets` `{ directory: "../web/dist", binding: "ASSETS", not_found_handling: "none", run_worker_first: ["/*", "!/assets/*", "!/data/*"] }`, `keep_vars: true`, `preview_urls: true`, `workers_dev: true`, `observability: { enabled: true }`; no `vars`, no account id
- [X] T012 [US1] Root `package.json` scripts (research R9): `cf:build` (`BASE_PATH=/ pnpm --filter @santa/web build && pnpm --filter @santa/edge write-headers`), `cf:check` (`pnpm cf:build && pnpm --filter @santa/edge exec wrangler deploy --dry-run --outdir dist`), `cf:dev` (`pnpm cf:build && pnpm --filter @santa/edge exec wrangler dev`), `cf:deploy` (`pnpm cf:build && pnpm --filter @santa/edge exec wrangler deploy`); add `apps/edge/dist` and `.wrangler` to `.gitignore` if not covered
- [X] T013 [US1] Run `pnpm cf:check` and `pnpm cf:dev`; check with curl (quickstart §4): hashed-miss fall-through reaches the Worker (404 `no-store`), `_headers` applied to an existing `/assets/*` file, `.mjs` served as JavaScript and `.glb` as `model/gltf-binary`, deep link → page; record the outcomes under "Verification notes" below and apply the research fallbacks (R2, R12) if any check fails
- [X] T014 [US1] Make `apps/web/e2e/http-contract.spec.ts` root-aware: skip the prefix-redirect test when the base URL's path is `/`; accept `Server: cloudflare` as well as `nginx`/absent; then run `E2E_BASE_URL=http://localhost:8787/ pnpm --filter @santa/web exec playwright test smoke.spec.ts http-contract.spec.ts` against `pnpm cf:dev` until green
- [X] T015 [US1] Add CI job `edge` to `.github/workflows/ci.yml` (needs `verify`; same pinned checkout/pnpm/node actions): `pnpm install --frozen-lockfile`, `pnpm cf:check`, `playwright install --with-deps chromium`, start `pnpm --filter @santa/edge exec wrangler dev --port 8787` in the background with `WRANGLER_SEND_METRICS=false`, wait for `http://localhost:8787/healthz`, run the two specs with `E2E_BASE_URL=http://localhost:8787/`, upload the report on failure; no Cloudflare secrets
- [X] T016 [US1] README: new "Deploy to Cloudflare" section (FR-015): one-time Workers Builds connection (repo, root directory `apps/edge`, build command empty, deploy command `pnpm cf:deploy`, `NODE_VERSION=26` build variable if needed), what gets served at the root, free-plan notes, optional custom domain, local `pnpm cf:dev`/`cf:check`; keep the Pi "Deploy" section as is, introduce both targets at the top

**Checkpoint**: MVP: Cloudflare-ready repo, smoke e2e green on the Workers runtime.

## Phase 4: User Story 2 – Pi deployment unchanged (P1)

**Goal**: Compose works as before; `/` refused on the Pi. **Independent test**: full e2e green on
`docker compose up -d --build`; `BASE_PATH=/` build fails with a message.

- [X] T017 [P] [US2] Refuse `BASE_PATH=/` in `docker/web/Dockerfile` (build stage, before `pnpm ... build`: `case` with a clear message "BASE_PATH=/ is for the Cloudflare build only; use a prefix such as /santa") and in `docker/nginx/entrypoint.sh`; update the comments in `.env.example` and `compose.yaml` to say the root is not allowed on the Pi
- [X] T018 [P] [US2] Drift guard `apps/edge/test/piDefaults.test.ts`: parse the `${VAR:-default}` defaults in `compose.yaml` and the `ENV` block in `docker/web/Dockerfile`; assert each equals `RUNTIME_DEFAULTS` (FR-008 "same values as the Pi"); add `apps/edge/turbo.json` (`extends: ["//"]`) declaring `compose.yaml` and `docker/web/Dockerfile` (via `$TURBO_ROOT$/...`) plus `$TURBO_DEFAULT$` as `test` inputs so the cache invalidates when they change
- [X] T019 [US2] Run `docker compose up -d --build --wait` and the full `pnpm e2e` alone; this also proves the image's `pnpm install --frozen-lockfile --filter "@santa/web..."` still works with the new `apps/edge` lockfile importer absent from the image; check `BASE_PATH=/ docker compose build web` fails with the message; record results

## Phase 5: User Story 3 – Preview URLs (P2)

**Goal**: branches deploy to preview URLs without touching production.

- [X] T020 [US3] Root script `cf:preview` (`pnpm cf:build && pnpm --filter @santa/edge exec wrangler versions upload`) in `package.json`; README: enable "Builds for non-production branches" with command `pnpm cf:preview`, where preview URLs appear (PR comment / dashboard), and that previews use the same Worker variables

## Phase 6: User Story 4 – Settings overrides (P3)

**Goal**: dashboard overrides apply and survive deploys; invalid values fail visibly.

- [X] T021 [US4] Tests first in `apps/edge/test/handler.test.ts`: an override (e.g. `IMAGERY_MAX_ZOOM: '12'`, `MAP_CONNECT_SRC` with an extra origin) shows in `/config.json` and in the CSP; an invalid value (`IMAGERY_MAX_ZOOM: '99'`, a `"` in `MAP_ATTRIBUTION`, `;` in `MAP_CONNECT_SRC`) makes the page, `/config.json`, `/api/time` and `/healthz` answer 500 `text/plain; charset=utf-8` naming the variable, `no-store`, security headers with the default CSP; `console.error` is called; the imagery-origin warning goes to `console.warn`; implement in `apps/edge/src/handler.ts` if not already
- [X] T022 [US4] README: overriding settings in the dashboard (Settings → Variables, plain text, same names as `.env`), why the repo has no `vars` (`keep_vars`), checking an override locally with `wrangler dev --var NAME:value`

## Phase 7: Polish & Cross-Cutting

- [X] T023 Update `CLAUDE.md`/agent guidance only if it exists and mentions deployment (do not create one)
- [X] T024 Run `pnpm format:check`, `pnpm verify`, `pnpm build`, `pnpm cf:check`; fix findings (run `tsc` after any eslint autofix)
- [X] T025 Final review sub-agent on the whole branch diff against spec FR-001..FR-019; fix, re-review (max 3 rounds)

## Verification notes

T013 (`wrangler dev`, wrangler 4.171.1, 2026-12-11):

- Endpoints, page, deep links and unhashed files run the Worker: headers and caching as the
  contract. `POST /api/time` → 405 with `Allow: GET, HEAD`.
- Existing hashed files skip the Worker and get the `_headers` rule: `.mjs` →
  `text/javascript; charset=utf-8`, `.glb` → `model/gltf-binary`, route → `application/json`,
  all `public, max-age=31536000, immutable` with the security headers. No `Content-Type` override
  needed (R12).
- Hashed misses (`/assets/missing.js`, `/data/missing.json`) do **not** fall through to the
  Worker: the asset layer answers `404` with the `_headers` rule. Accepted and recorded (spec
  "Implementation finding", contract row updated); the Worker's own hashed-404 branch remains
  for `run_worker_first: true` setups and unit tests.

Review of US1: the map's web worker (`.mjs`) takes its CSP from its own response, so it now runs
the Worker (narrowed `run_worker_first`); verified on `wrangler dev` with an overridden
`MAP_CONNECT_SRC`: the `.mjs` carries the extra origin, `.js`/`.css`/`.woff2` keep the default
`_headers` rule, a missing `.mjs` gets the Worker's `404` `no-store`. Guarded by
`apps/edge/test/wranglerConfig.test.ts`.

T019 (2026-12-11): `docker compose up -d --build --wait` with no `.env`, then the full `pnpm e2e`
alone: 134 passed, 1 skipped (the opt-in `E2E_PERF=1` quality check), unchanged URL
`http://localhost:8080/santa/`. `BASE_PATH=/ docker compose build web` stops with "BASE_PATH=/ is
for the Cloudflare build only; use a prefix such as /santa"; the image's
`pnpm install --frozen-lockfile --filter "@santa/web..."` passed with the new `apps/edge` lockfile
importer absent from the image.

## Dependencies

- Phase 1 → Phase 2 → US1 (Phase 3). US2 tasks T017/T018 need only Phase 2; T019 after T017.
- US3 and US4 depend on US1 (T009, T012). Polish last.

## Parallel examples

- Phase 2: T004, T005, T006, T007 touch different files.
- US2: T017 and T018 in parallel.

## Implementation strategy

MVP is US1 + US2 (both P1): the Cloudflare-ready repo with the Pi unchanged. US3 and US4 are small
additions on top. One PR for the whole feature.
