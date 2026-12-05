---

description: "Task list for Santa Claus Observer MVP"
---

# Tasks: Santa Claus Observer MVP

**Input**: Design documents from `specs/001-santa-observer-mvp/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. The constitution (Principle III) mandates TDD for critical paths, logic
and edge cases. Test tasks MUST be written first and MUST fail before the matching
implementation task. Trivial glue, styling and MapLibre internals are not tested
(research.md R10).

**Organization**: Tasks are grouped by user story so each story can be implemented, tested
and demonstrated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: User story the task belongs to (US1 to US5 from spec.md)

## Path Conventions

pnpm/Turborepo monorepo (plan.md "Project Structure"):

- `apps/web/`: React + Vite SPA (`@santa/web`)
- `packages/santa-core/`: pure domain logic (`@santa/core`), tests colocated as `*.test.ts`
- `packages/route-data/`: route generator and committed `route.json` (`@santa/route-data`)
- `docker/web/`, `compose.yaml`: container and orchestration

## Per-Task Definition of Done (constitution, Development Workflow)

For **every** task below:

1. Write failing tests first where the task is a test task or covers critical logic.
2. `pnpm verify` (lint, typecheck, test), `pnpm build` and `pnpm audit --audit-level=critical`
   pass. Tasks that touch dependencies, `docker/` or `compose.yaml` also pass `pnpm build:arm64`
   (`docker buildx build --platform linux/arm64`) and `pnpm scan` (from task T030 onward).
3. Run an **independent reviewer sub-agent** on the task's diff. It gets the code and the task
   text, not the implementer's conclusions.
4. If issues are found, fix them and run a **new** independent review on the fix diff.
5. At most **3 review rounds** per task. Report anything still open after round 3 to the user
   and record it as a follow-up.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo skeleton with tooling, so every later task can run `pnpm verify`.

- [X] T001 Create root workspace files: `package.json` (private, `"packageManager": "pnpm@12.26.0"`, `engines.node` `>=26`, scripts `dev`, `build`, `build:arm64`, `verify`, `test`, `lint`, `typecheck`, `e2e`, `audit`, `scan`, `loadtest`, `prepare` delegating to `turbo`/scripts), `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `.nvmrc` (`26`), `.gitignore` (node_modules, dist, .turbo, coverage, test-results, playwright-report, `packages/route-data/.cache`, `.env`), and `.editorconfig` at repository root
- [X] T002 Create `turbo.json` with tasks `build` (dependsOn `^build`, outputs `dist/**`), `test`, `lint`, `typecheck` (dependsOn `^build`), `dev` (persistent, no cache), and a root `verify` script running `turbo run lint typecheck test` in `package.json`
- [X] T003 [P] Create `tsconfig.base.json` (TypeScript 6.0.3, `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `target`/`lib` ES2022, `module` ESNext, `moduleResolution` bundler, `verbatimModuleSyntax: true`) at repository root
- [X] T004 [P] Create `eslint.config.js` (ESLint 10 flat config, typescript-eslint 8.74 `strictTypeChecked`, react-hooks rules for `apps/web`), `.prettierrc.json` and `.prettierignore` at repository root; add `lint` scripts to each workspace; verify `eslint-plugin-react-hooks` (maintenance, no critical CVE) per Principle IV before adding
- [X] T005 [P] Add a pre-commit hook running Prettier check and ESLint on staged files in `lefthook.yml` (candidate `lefthook`; verify maintenance and CVE status per Principle IV before adding), installed via the root `prepare` script (constitution: Technology & Platform Constraints)
- [X] T006 [P] Add `.github/workflows/ci.yml`: on push and pull request run `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm build`, `pnpm audit --audit-level=critical`, the arm64 image build (buildx with QEMU) and `pnpm scan`; pin every action by commit SHA (constitution: merge gates)
- [X] T007 [P] Scaffold `packages/santa-core/` with `package.json` (`@santa/core`, ESM, `exports` → `./src/index.ts` for workspace use, deps `valibot@^1.6`, `@turf/distance@^7.5`, `@turf/bearing@^7.5`, `@turf/destination@^7.5`, `@turf/helpers@^7.5`; devDeps `vitest@^5.1`), `tsconfig.json`, `vitest.config.ts` and empty `src/index.ts`
- [X] T008 [P] Scaffold `packages/route-data/` with `package.json` (`@santa/route-data`, dep `@santa/core: workspace:*`, scripts `generate` → `node scripts/generate.ts`, `test` → `vitest run`), `tsconfig.json`, `vitest.config.ts` and `src/index.ts`
- [X] T009 [P] Scaffold `apps/web/` with Vite 8 + React 19.3 (`package.json` as `@santa/web`, deps `react@^19.3`, `react-dom@^19.3`, `maplibre-gl@^6.21`, `zustand@^5.1`, `@santa/core`, `@santa/route-data`; devDeps `@vitejs/plugin-react@^6.3`, `vitest@^5.1`, `jsdom@^31`, `@testing-library/react@^16.3`, `@testing-library/dom@^10`, `@playwright/test@^1.65`), `index.html`, `src/main.tsx`, `src/app/App.tsx` placeholder, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts` (environment `jsdom`)
- [X] T010 Run `pnpm install`, commit `pnpm-lock.yaml`, and confirm `pnpm verify`, `pnpm build` and `pnpm audit --audit-level=critical` all pass on the empty skeleton (fix any version conflicts by staying within the versions verified in research.md R6)

**Checkpoint**: Monorepo builds; tooling green.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Domain engine, route data, trusted time, app shell, map bootstrap and the
production container. Every user story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Route model (`@santa/core`)

- [X] T011 [P] Create a synthetic test route builder in `packages/santa-core/src/test-utils/route-fixture.ts` that produces a schema-valid route (200 stops spread across offsets from +840 to -660, including an antimeridian pair near Fiji/Samoa and a high-latitude stop) with override hooks for individual fields
- [X] T012 Write failing tests for `parseRoute` in `packages/santa-core/src/route/parse.test.ts`. Cases:
  - Accepts the fixture.
  - Rejects unknown properties.
  - `schemaVersion` must be `1`.
  - `routeVersion` must match `^\d{4}\.\d+$`.
  - Stop `id` must match `^[a-z]{2}-[a-z0-9-]+$`.
  - `countryCode` must match `^[A-Z]{2}$`.
  - `lat` `-90..90`, `lon` `-180..180`.
  - `utcOffsetMinutes` `-720..840`, `arrivalOffsetSeconds` `0..3540`.
  - `gifts` integer `>= 0`, `dwellSeconds` `1..120`, `returnFlightSeconds` `600..7200`, `stops` `200..400` items.
  - Duplicate stop ids are rejected.
  - Absolute arrivals that are not strictly increasing in array order are rejected.
  - A gap between consecutive arrivals smaller than `dwellSeconds` plus 1 second is rejected.
  - A first arrival earlier than departure + 600 s (`MIN_FIRST_FLIGHT_SECONDS`) is rejected.
  - Thrown `RouteValidationError` includes the offending path and reason.
- [X] T013 Implement the Valibot route schema and `parseRoute` / `RouteValidationError` in `packages/santa-core/src/route/schema.ts` and `packages/santa-core/src/route/parse.ts`, mirroring `specs/001-santa-observer-mvp/contracts/route.schema.json` plus the cross-field rules; export types `Route`, `Stop`, `GeoPoint` from `packages/santa-core/src/index.ts`
- [X] T014 [P] Write failing tests for derived times in `packages/santa-core/src/route/times.test.ts`. Cases:
  - `departureUtc(route, 2026)` equals `2026-12-24T10:00:00Z` for `departureLocalMidnightOffsetMinutes = 840`.
  - `arrivalUtc` follows `Date.UTC(Y, 11, 25) - utcOffsetMinutes*60_000 + arrivalOffsetSeconds*1000` for offsets +840, +345 (+05:45), -570 (-09:30), -660.
  - `returnUtc` equals the last departure plus `returnFlightSeconds`.
  - `seasonYear` at `2027-01-01T00:00:00.000Z` is 2027, and at `2026-12-31T23:59:59.999Z` is 2026.
- [X] T015 Implement `seasonYear`, `departureUtc`, `arrivalUtc`, `departFromStopUtc`, `returnUtc` in `packages/santa-core/src/route/times.ts` per data-model.md "Derived times"

### Geo (`@santa/core`)

- [X] T016 [P] Write failing tests in `packages/santa-core/src/geo/geo.test.ts`. Cases:
  - `greatCircleDistanceKm` Prague–London within 1% of 1035 km.
  - `interpolateGreatCircle` at fractions 0, 1 and 0.5 (the midpoint is equidistant).
  - Start at the North Pole (`lat 90`) heads toward `b.lon` without NaN.
  - `initialBearingDeg` is in range `0..360`.
  - `densifyLeg` keeps consecutive points at most 100 km apart.
  - `unwrapLongitudes` turns a path from Fiji (178) to Samoa (-172) into continuous longitudes (178 → 188) and handles the reverse direction.
- [X] T017 Implement `packages/santa-core/src/geo/geo.ts` using `@turf/distance`, `@turf/bearing`, `@turf/destination` (`destination(a, distance*f, bearing)`, research.md R8), including the pole special case, `densifyLeg` and `unwrapLongitudes`

### Journey engine (`@santa/core`)

- [X] T018 Write failing tests for `getJourneyState` in `packages/santa-core/src/journey/state.test.ts`. Cases:
  - `phase` is `'pre-departure'` before departure.
  - Exactly at `departureUtc` it is `'in-flight'` at home.
  - Exactly at an arrival it is `'at-stop'` and the stop is counted visited, so `giftsDelivered` includes it.
  - Exactly at arrival plus dwell it is `'in-flight'` toward the next stop.
  - On the last leg `nextStopIndex` is `null` and `nextArrivalUtc` is the return time.
  - At `returnUtc` and after it is `'returned'`, with all stops visited.
  - Same inputs give deep-equal outputs.
  - `stopsVisited` and `giftsDelivered` never decrease (sample every 60 s across the whole fixture).
  - Continuity: `distance(position(t), position(t+1s)) < 50 km` sampled across the whole fixture, including the antimeridian and polar legs.
  - `headingDeg` is in `0..360`.
- [X] T019 Implement `getJourneyState` (binary search on arrival times) in `packages/santa-core/src/journey/state.ts`, returning `JourneyState` exactly as listed in data-model.md (phase, position, headingDeg, lastStopIndex, nextStopIndex, nextArrivalUtc, stopsVisited, giftsDelivered, departureUtc, returnUtc)
- [X] T020 [P] Write failing tests in `packages/santa-core/src/journey/path.test.ts`:
  - `travelledPath` starts at home, passes through visited stops in order, ends at the current position, and uses unwrapped longitudes.
  - `remainingStopIndices` returns the not-yet-visited stops.
- [X] T021 Implement `travelledPath` and `remainingStopIndices` in `packages/santa-core/src/journey/path.ts`

### Clocks (`@santa/core`)

- [X] T022 [P] Write failing tests in `packages/santa-core/src/clock/trusted.test.ts`:
  - `createFixedClock` returns its instant.
  - `createTrustedClock` takes 3 samples and uses the one with the lowest round-trip time, with `offset = server + rtt/2 - deviceNow`.
  - A device clock 24 h wrong still yields server time within the RTT/2 error (SC-005).
  - Between syncs it advances using `monotonicNow`.
  - On fetch failure it falls back to the device clock with `isTrusted === false`.
  - A later successful sync sets `isTrusted === true`.
- [X] T023 Implement `createFixedClock` and `createTrustedClock` in `packages/santa-core/src/clock/fixed.ts` and `packages/santa-core/src/clock/trusted.ts` per contracts/santa-core-api.md

### Route data (`@santa/route-data`)

- [X] T024 [P] Write failing invariant tests in `packages/route-data/src/route-data.test.ts` for the committed `packages/route-data/data/route.json`:
  - `parseRoute` succeeds.
  - It has 200 to 400 stops.
  - Every `arrivalOffsetSeconds <= 3540` (SC-008).
  - Absolute arrivals are strictly increasing.
  - The first stop is at offset +840 and stops at -660 exist.
  - Every country capital in the source selection is present.
  - `attribution` mentions GeoNames and CC BY 4.0.
  - Departure-to-return span for 2026 is under 28 h, so the 600x preview stays under 3 min (SC-009).
- [X] T025 Implement the generator `packages/route-data/scripts/generate.ts` per research.md R7:
  - Download GeoNames `cities1000.zip` and `countryInfo.txt` into `packages/route-data/.cache/`.
  - Select all `PPLC` capitals plus the most populous cities up to about 300 stops, so every inhabited UTC offset is covered, with a manual override list for missing UTC+14 and UTC-11 settlements.
  - Compute `utcOffsetMinutes` at local midnight on 25 Dec of the generation year via `Intl.DateTimeFormat` `timeZoneName: 'longOffset'`.
  - Order each offset group east to west by greedy nearest neighbour.
  - Spread arrivals across `min(57 min, next group's midnight - 1 min)`.
  - Set `gifts = round(population * 0.2)`, `dwellSeconds = 20`, `returnFlightSeconds = 3600` and slug `id`s.
  - Write `packages/route-data/data/route.json`, then run it and commit the output.
- [X] T026 Export the parsed route and its raw JSON URL from `packages/route-data/src/index.ts`, and configure `apps/web/vite.config.ts` to emit it as hashed `/data/route.<hash>.json` (contracts/http-api.md)

### Serving & runtime config

- [X] T027 [P] Create `docker/web/Caddyfile` per contracts/http-api.md:
  - Listen on `:8080`.
  - `GET /api/time` responds `{"serverTimeMs": {time.now.unix_ms}}` with `Cache-Control: no-store`.
  - `GET /config.json` is built from `{env.TILES_URL}`, `{env.GLYPHS_URL}`, `{env.MAP_ATTRIBUTION}` with `Cache-Control: no-cache`.
  - `GET /healthz` returns `ok`.
  - SPA fallback to `index.html`, with immutable caching for hashed assets.
  - CSP exactly as in contracts/http-api.md: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; child-src blob:; connect-src 'self' {env.MAP_CONNECT_SRC}; font-src 'self'; frame-ancestors 'none'; base-uri 'self'`.
  - Other headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self)`.
- [X] T028 [P] Create `docker/web/Dockerfile`:
  - Build stage `node:26-alpine` with `corepack enable`, `pnpm install --frozen-lockfile` and `pnpm --filter @santa/web build`.
  - Runtime stage `caddy:2-alpine` at Caddy `>=2.11.8` (research.md R5), with `USER 10001`, writable `/data` and `/config`, `EXPOSE 8080`, and a `HEALTHCHECK` using `wget -qO- http://127.0.0.1:8080/healthz`.
- [X] T029 Create `compose.yaml` (single `web` service built from `docker/web/Dockerfile`, port `${WEB_PORT:-8080}:8080`, env `TILES_URL`, `GLYPHS_URL`, `MAP_ATTRIBUTION`, `MAP_CONNECT_SRC` with OpenFreeMap defaults, `restart: unless-stopped`, `read_only: true` with tmpfs where needed, healthcheck) and `.env.example`. Verify `docker compose up -d --build`, `curl localhost:8080/healthz`, `/api/time`, `/config.json` and a `docker buildx build --platform linux/arm64` succeed.
- [X] T030 Add `scripts/scan.sh` (Trivy 0.77.0 image pinned by `@sha256` digest, `--severity CRITICAL --exit-code 1` against the built `web` image) and wire root scripts `pnpm scan` and `pnpm build:arm64`; run both once on the image from T029 (research.md R6, Trivy note; constitution Principle IV)
- [X] T031 [P] Add a dev middleware plugin in `apps/web/vite.config.ts` serving `/api/time` and `/config.json` with exactly the same shapes as contracts/http-api.md

### Web app foundation

- [X] T032 [P] Write failing tests:
  - `apps/web/src/services/config.test.ts`: a missing, non-JSON or partial `/config.json` falls back to defaults field by field.
  - `apps/web/src/services/routeLoader.test.ts`: an invalid route yields an error result, not a throw.
- [X] T033 Implement `apps/web/src/services/config.ts`, `apps/web/src/services/routeLoader.ts` and `apps/web/src/services/timeSync.ts`. `timeSync` wraps `createTrustedClock` with `fetch('/api/time')`, resyncs every 10 min and on `visibilitychange`, `pageshow`, `focus` and `online`, plus a wake detector (on each tick, if device-clock elapsed exceeds monotonic elapsed by more than 2 s since the last check, call `sync()`; the device clock is only a trigger, never a time source), and exposes `isTrusted`.
- [X] T034 Implement the Zustand store in `apps/web/src/app/store.ts` (`mode: 'live' | 'preview'`, `view: '2d' | '3d'`, `follow`, `selectedStopIndex`, `areaStopIndex`, `notices[]`, `webgl2Supported`, `snapshot` = 1 Hz `JourneyState`). Implement the app shell in `apps/web/src/app/App.tsx` with loading and friendly error screens (invalid route, config failure).
- [X] T035 Implement the frame ticker in `apps/web/src/app/ticker.ts`:
  - A `requestAnimationFrame` loop reads the active `Clock` and computes `getJourneyState`, calling registered per-frame listeners.
  - It publishes a store snapshot at most once per second.
  - It recomputes immediately on `visibilitychange`, with no replay of missed movement.
  - It exposes a read-only `window.__SANTA_STATE__` for e2e assertions.
- [X] T036 Implement the map bootstrap:
  - `apps/web/src/map/useMaplibre.ts` (create one map instance, lazy-load `maplibre-gl` via dynamic import so the panel renders first).
  - `apps/web/src/map/style.ts` (night-themed style spec v25 using the config `tilesUrl`, `glyphsUrl` and `attribution`).
  - WebGL2 detection; without WebGL2, render the non-blank status view (journey state, info panel, My location) with a visible notice in `apps/web/src/panels/StatusView.tsx` (FR-015, constitution v1.1.0 Principle II).
- [X] T037 Configure Playwright in `apps/web/playwright.config.ts` (baseURL from `E2E_BASE_URL`, default `http://localhost:8080`; Chromium project gating, Firefox and WebKit projects optional). Add fixtures in `apps/web/e2e/fixtures.ts`: a `setJourneyTime(iso)` helper mocking `/api/time` via `page.route` and calling `page.clock.install`, plus a helper reading `window.__SANTA_STATE__`.

**Checkpoint**: `docker compose up` serves an app shell with the map. The core engine is
fully tested. User stories can start.

---

## Phase 3: User Story 1 - Watch Santa live on a 2D world map (Priority: P1) 🎯 MVP

**Goal**: During the journey, the visitor sees Santa moving live on a 2D map, with the
travelled path, the next stop and an info panel.

**Independent Test**: With the time fixed at 24 Dec 22:30 UTC, Santa's position, travelled
path, next stop and gift count match `getJourneyState` (quickstart.md scenario B).

### Tests for User Story 1 ⚠️

- [X] T038 [P] [US1] Write failing e2e scenario B in `apps/web/e2e/live-2d.spec.ts`: at `2026-12-24T22:30:00Z` the info panel shows the next stop, countdown, `stopsVisited/total` and gifts equal to `window.__SANTA_STATE__`; after advancing the clock past the next arrival, that stop shows as visited and gifts increase by its `gifts`; no CSP violation is logged in the browser console while the map loads
- [X] T039 [P] [US1] Write failing tests in `apps/web/src/panels/format.test.ts` for `formatCountdown` (`hh:mm:ss`, never negative), `formatGifts` (locale thousands separators) and `formatLocalTime` (a visitor-timezone arrival time from a UTC instant via `Intl`)

### Implementation for User Story 1

- [X] T040 [P] [US1] Implement `apps/web/src/panels/format.ts` to pass T039
- [X] T041 [US1] Implement map sources and layers in `apps/web/src/map/layers.ts`:
  - `santa` single point with a sleigh icon from `apps/web/public/icons/`, using `icon-rotate` from `headingDeg`.
  - `travelled` line.
  - `stops` points with a `visited` property styled differently from upcoming stops (FR-007).
  - Latitudes clamped to ±85.05° for display in mercator only.
- [X] T042 [US1] Wire the ticker to the map in `apps/web/src/map/updateMap.ts`: update the `santa` source every frame, `travelled` on leg change and at most 4 times per second, and the `stops` visited flags on arrival (research.md R9)
- [X] T043 [P] [US1] Implement `apps/web/src/panels/InfoPanel.tsx` (FR-013), mounted both over the map and inside `apps/web/src/panels/StatusView.tsx` (no-WebGL view, constitution Principle II): the current location or "In flight to <next stop>", next stop, countdown to next arrival, `stopsVisited` of total, and total gifts, rendered from the 1 Hz snapshot
- [X] T044 [US1] Implement Follow Santa in `apps/web/src/map/follow.ts` and `apps/web/src/panels/FollowButton.tsx` (FR-012): when on, re-centre on Santa each frame; user-initiated pan, zoom or rotate (events with `originalEvent`) switches it off
- [X] T045 [US1] Implement `apps/web/src/panels/StopDetails.tsx` and stop click handling in `apps/web/src/map/layers.ts` (FR-014): name, country, arrival time in the visitor's own time zone, gifts, visited/upcoming
- [X] T046 [US1] Implement `apps/web/src/panels/Notices.tsx`: a non-blocking notice on map tile/style load errors (Santa, path and panel stay visible) and a "time not verified" notice when `isTrusted === false`
- [X] T047 [US1] Implement the responsive layout in `apps/web/src/styles/app.css` (FR-019): usable from 360 px portrait without horizontal scrolling; the panel collapses to a bottom sheet on small screens

**Checkpoint**: The MVP is complete. The live 2D tracking works end to end on the composed
stack.

---

## Phase 4: User Story 2 - Watch Santa on a 3D globe and switch views (Priority: P2)

**Goal**: A 3D globe view with the same journey state, and switching between views without
losing context.

**Independent Test**: With a fixed time, switch 2D → 3D → 2D. Position, next stop, gifts and
follow mode stay identical, and each switch takes under 2 s (quickstart.md scenario C).

### Tests for User Story 2 ⚠️

- [X] T048 [P] [US2] Write failing tests in `packages/santa-core/src/prefs/prefs.test.ts`:
  - `parsePreferences` never throws.
  - `null`, non-JSON and corrupt values give defaults `{ view: '2d', follow: true }`.
  - `view` must be `'2d' | '3d'`.
  - An `areaStopId` not present in the route is ignored.
  - `serializePreferences` round-trips.
- [X] T049 [P] [US2] Write failing store tests in `apps/web/src/app/store.test.ts`:
  - Switching view keeps `follow` and `selectedStopIndex`.
  - Requesting `'3d'` when globe is unsupported keeps `'2d'` and adds a notice.
  - The view choice is persisted to `localStorage` key `santa-observer:prefs:v1`.
- [X] T050 [P] [US2] Write failing e2e scenario C in `apps/web/e2e/view-switch.spec.ts`: at `2026-12-24T22:30:00Z`, toggling 2D → 3D → 2D keeps `window.__SANTA_STATE__`, the info panel values and the follow toggle unchanged, and each switch completes within 2 s

### Implementation for User Story 2

- [X] T051 [US2] Implement `parsePreferences` and `serializePreferences` in `packages/santa-core/src/prefs/prefs.ts`, and storage in `apps/web/src/services/preferences.ts` (FR-016)
- [X] T052 [US2] Implement the projection switch in `apps/web/src/map/projection.ts`:
  - `'2d'` maps to `setProjection({ type: 'mercator' })` and `'3d'` maps to `setProjection({ type: 'globe' })`, with sky and atmosphere only in globe.
  - Latitude clamping applies only in mercator.
  - On failure, revert to mercator, mark globe unsupported and push a notice (FR-015).
- [X] T053 [US2] Implement `apps/web/src/panels/ViewToggle.tsx` and store actions in `apps/web/src/app/store.ts`: one-click 2D/3D switch without reload, restoring the saved view on load (FR-011, FR-016)
- [X] T054 [US2] Make Follow Santa work in globe in `apps/web/src/map/follow.ts`: the globe camera centres on Santa; drag-rotate and zoom on the globe switch follow off (US2 scenario 3)

**Checkpoint**: US1 and US2 both work independently.

---

## Phase 5: User Story 3 - Know what is happening before and after the journey (Priority: P3)

**Goal**: A North Pole countdown before departure, an automatic start, and a final summary
after return.

**Independent Test**: At 1 Dec there is a countdown at the North Pole; at 26 Dec there is a
summary with all stops visited (quickstart.md scenarios A and D).

### Tests for User Story 3 ⚠️

- [X] T055 [P] [US3] Write failing e2e scenarios A and D in `apps/web/e2e/before-after.spec.ts`:
  - At `2026-12-01T12:00:00Z`, Santa is at the North Pole with a countdown to `2026-12-24T10:00:00Z`.
  - Advancing the clock past departure starts live tracking without a reload.
  - At `2026-12-26T12:00:00Z`, the summary shows all stops visited and the final gift total.
- [X] T056 [P] [US3] Extend `apps/web/src/panels/format.test.ts` with failing cases for `formatCountdown` including days (`Xd hh:mm:ss`), exactly zero, and more than 300 days (on 1 Jan)

### Implementation for User Story 3

- [X] T057 [US3] Extend `formatCountdown` in `apps/web/src/panels/format.ts` to pass T056
- [X] T058 [US3] Implement `apps/web/src/panels/Countdown.tsx` and the pre-departure map state (Santa marker at home, no travelled path) in `apps/web/src/map/updateMap.ts` (FR-017); the ticker phase change to `'in-flight'` switches the UI to live tracking automatically
- [X] T059 [US3] Implement `apps/web/src/panels/Summary.tsx` and the returned map state (all stops visited, full path) in `apps/web/src/map/updateMap.ts` (FR-018)

**Checkpoint**: The app is meaningful on any day of the year.

---

## Phase 6: User Story 4 - See when Santa reaches the visitor's area (Priority: P4)

**Goal**: The visitor chooses an area by city search or browser location and sees the ETA and
distance; the exact location never leaves the device.

**Independent Test**: Search "Prag", select Prague, and check the ETA and distance against the
route; deny geolocation and see a message while search keeps working (quickstart.md
scenario F).

### Tests for User Story 4 ⚠️

- [X] T060 [P] [US4] Write failing tests in `packages/santa-core/src/location/location.test.ts`:
  - `searchStops` is case- and diacritic-insensitive ("prag" finds Prague, "sao paulo" finds São Paulo).
  - It matches city and country name, ranks prefix matches first, returns at most 10 results, and returns an empty list for a blank query.
  - `nearestStop` returns the minimum great-circle distance stop, including across the antimeridian.
  - `areaStatus` returns `{ status: 'upcoming', arrivalUtc, distanceKm }` before arrival and `{ status: 'visited', arrivalUtc }` from the exact arrival instant.
- [X] T061 [P] [US4] Write failing tests in `apps/web/src/services/geolocation.test.ts`:
  - `getCurrentPosition` is only called by `requestArea()`.
  - Options are `{ enableHighAccuracy: false, timeout: 10000, maximumAge: 3600000 }`.
  - Denied, timeout and unsupported cases map to typed errors.
  - The result is the nearest stop index plus the visitor-to-stop distance; coordinates are not retained.
  - Only the resulting stop id is persisted; raw coordinates are never written to `localStorage` (FR-030).
- [X] T062 [P] [US4] Write failing e2e scenario F in `apps/web/e2e/my-location.spec.ts`:
  - Searching "Prag" and selecting Prague shows the ETA in local time and a live distance.
  - With geolocation granted near Prague, Prague is selected.
  - With geolocation denied, a friendly message appears and search still works.

### Implementation for User Story 4

- [X] T063 [US4] Implement `searchStops`, `nearestStop` and `areaStatus` in `packages/santa-core/src/location/location.ts`
- [X] T064 [US4] Implement `apps/web/src/services/geolocation.ts` (on request only; coordinates are passed straight to `nearestStop` and discarded)
- [X] T065 [US4] Implement `apps/web/src/panels/MyLocation.tsx` (also mounted inside `StatusView.tsx`) (FR-026 to FR-029): a search box with suggestions, a "Use my location" button, a denial/timeout message, a one-time "Nearest stop: <name>, <N> km from you" after "Use my location" (component state only, never persisted), and the ETA in local time with live distance or "already visited at …". Persist only `areaStopId` via `apps/web/src/services/preferences.ts` and highlight the chosen stop in `apps/web/src/map/layers.ts`.

**Checkpoint**: Personal ETA works with no personal data leaving the device.

---

## Phase 7: User Story 5 - Watch a sped-up preview of the journey (Priority: P5)

**Goal**: Outside the live window, the visitor can play the whole journey at 1x, 60x or 600x
with pause, resume, restart and exit; it is clearly labelled.

**Independent Test**: At 1 Dec, start the preview at 600x; it completes in under 3 min and its
state equals the live state at the same journey moment (quickstart.md scenario E).

### Tests for User Story 5 ⚠️

- [X] T066 [P] [US5] Write failing tests in `packages/santa-core/src/clock/preview.test.ts`:
  - It starts at `startUtc` with speed default `60` and allowed speeds `1 | 60 | 600`.
  - `setSpeed` re-anchors at the current journey time, with no jump.
  - `pause` freezes, `play` resumes and `restart` returns to `startUtc`.
  - Time is clamped to `endUtc`, with status `'ended'`.
  - `getJourneyState` with the preview clock equals `getJourneyState` with a fixed clock at the same journey time (FR-024).
- [X] T067 [P] [US5] Write failing store tests in `apps/web/src/app/store.test.ts`:
  - Starting the preview is rejected while the live phase is `'in-flight'` or `'at-stop'` (FR-025).
  - Live departure arriving during a preview ends it and pushes a notice.
  - An ended or exited preview returns to `mode: 'live'`.
  - The view and follow state are kept throughout.
- [X] T068 [P] [US5] Write failing e2e scenario E in `apps/web/e2e/preview.spec.ts`:
  - At `2026-12-01T12:00:00Z`, "Watch preview" is visible.
  - At 600x the journey reaches `'returned'` within 3 min of simulated playback (use `page.clock` fast-forward).
  - The "Preview" label and simulated time are visible throughout.
  - At the end the app returns to the countdown.

### Implementation for User Story 5

- [X] T069 [US5] Implement `createPreviewClock` in `packages/santa-core/src/clock/preview.ts` per contracts/santa-core-api.md
- [X] T070 [US5] Implement preview mode in `apps/web/src/app/store.ts` and `apps/web/src/app/ticker.ts`, swapping the active clock between `TrustedClock` and `PreviewClock` with the guards from T067
- [X] T071 [US5] Implement `apps/web/src/panels/PreviewControls.tsx` (speed 1x/60x/600x, pause/resume, restart, exit, "Preview" banner with the simulated journey time), and add the "Watch preview" button to `apps/web/src/panels/Countdown.tsx` and `apps/web/src/panels/Summary.tsx`

**Checkpoint**: All five user stories work independently.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Release hardening, Pi validation and documentation.

- [X] T072 [P] Implement `apps/web/src/panels/About.tsx` with attributions: GeoNames (CC BY 4.0), "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" (or the configured `MAP_ATTRIBUTION`), and `routeVersion` (FR-021)
- [X] T073 [P] Add the load test `scripts/loadtest.mjs` (verify `autocannon` against Principle IV before adding; 200 connections for 60 s against `/`, the hashed route URL read from the built `index.html` or Vite manifest, and `/api/time`) wired to `pnpm loadtest` (SC-006)
- [X] T074 Performance pass in `apps/web/src/map/`: confirm 60 fps on a laptop and at least 30 fps on a phone in both views; reduce densification and disable atmosphere under `prefers-reduced-motion` or sustained low FPS; confirm Santa is visible under 3 s on broadband (SC-001, SC-004)
- [X] T075 [P] Write `README.md`: project overview, dev setup (`corepack enable`, `pnpm install`, `pnpm dev`), `pnpm verify`, Raspberry Pi 5 deployment with `docker compose up -d`, `.env` options, switching `TILES_URL` to self-hosted tiles, and yearly route regeneration
- [ ] T076 Run the full quickstart validation on the Raspberry Pi 5: `docker compose up -d --build`; scenarios A to F via `pnpm e2e` (Chromium, then Firefox and WebKit); the manual checks (antimeridian, no WebGL, wrong device clock, 360 px phone); `docker stats` under `pnpm loadtest`, staying under 1 GB; `pnpm scan` and `pnpm audit --audit-level=critical` clean; `pnpm licenses list` shows only licences compatible with self-hosted use (Principle IV). Record the results in `specs/001-santa-observer-mvp/quickstart.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup. It BLOCKS all user stories.
- **User Stories (Phases 3 to 7)**: depend on Foundational; additionally US2 → US1 and
  US5 → US3 (see below). Priority order is P1 → P2 → P3 → P4 → P5.
- **Polish (Phase 8)**: after the desired stories are complete. T076 is last.

### User Story Dependencies

- **US1 (P1)**: Foundational only. Provides `layers.ts`, `updateMap.ts`, `follow.ts`, `format.ts`, which later stories extend.
- **US2 (P2)**: Depends on US1 (follow toggle `FollowButton.tsx` and `follow.ts` are extended by T054 and asserted by T050).
- **US3 (P3)**: Foundational only. Extends `format.ts` and `updateMap.ts` (sequence after US1 if both are in progress).
- **US4 (P4)**: Foundational only. Reuses `preferences.ts` from US2 if present; otherwise creates it.
- **US5 (P5)**: Depends on US3 (adds the "Watch preview" button to `Countdown.tsx` and `Summary.tsx`).

### Within Foundational

- T011 → T012 → T013 → T014/T015 → T016/T017 → T018/T019 → T020/T021; T022/T023 in parallel with geo/journey.
- T024 needs T013. T025 needs T013 and T015. T026 needs T025.
- T027, T028 and T031 run in parallel. T029 needs T027 and T028. T030 needs T029.
- T032 → T033 → T034 → T035 → T036. T037 needs T029.

### Within Each User Story

- Test tasks first, and they MUST fail.
- Core (`@santa/core`) before web services, then UI, then wiring.
- Story checkpoint before moving to the next priority.

### Parallel Opportunities

- Setup: T003, T004, T005, T006, T007, T008, T009.
- Foundational: T011, T014 and T016 test authoring; T022 alongside the geo/journey chain; T024 once T013 is done; T027, T028 and T031 infrastructure in parallel with the core chain.
- Each story's test tasks marked [P] run together, then implementation follows.

---

## Parallel Example: User Story 1

```bash
# Tests first (parallel):
Task: "T038 [US1] Write failing e2e scenario B in apps/web/e2e/live-2d.spec.ts"
Task: "T039 [US1] Write failing tests in apps/web/src/panels/format.test.ts"

# Then independent implementation pieces (parallel):
Task: "T040 [US1] Implement apps/web/src/panels/format.ts"
Task: "T043 [US1] Implement apps/web/src/panels/InfoPanel.tsx"
Task: "T045 [US1] Implement apps/web/src/panels/StopDetails.tsx"
```

## Parallel Example: User Story 4

```bash
Task: "T060 [US4] Write failing tests in packages/santa-core/src/location/location.test.ts"
Task: "T061 [US4] Write failing tests in apps/web/src/services/geolocation.test.ts"
Task: "T062 [US4] Write failing e2e scenario F in apps/web/e2e/my-location.spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup.
2. Phase 2: Foundational (engine, route, time, shell, container).
3. Phase 3: US1.
4. **Stop and validate**: scenario B on `docker compose` locally and on the Pi.
5. Demo with the time mocked (preview arrives in US5).

### Incremental Delivery

1. Setup + Foundational gives a foundation ready to deploy on the Pi.
2. US1 adds live 2D (the MVP).
3. US2 adds the 3D globe and view switching.
4. US3 adds the countdown and summary, making the app meaningful all year.
5. US4 adds My location.
6. US5 adds the preview.
7. Polish, followed by Pi validation (T076).

Given today's date (2026-12-05), US1 to US3 are the minimum for Christmas Eve. US4 and US5 are
valuable but can slip.

---

## Notes

- [P] tasks touch different files and have no dependency on an incomplete task.
- Every task follows the Per-Task Definition of Done above (TDD, gates, and independent
  review with at most 3 rounds).
- Commit after each task with a Conventional Commit message.
- Follow-up (not in scope): move to TypeScript 7 once typescript-eslint supports a stable
  7.x (research.md R6).

## Phase 9: Convergence

- [X] T077 CRITICAL: make the gating e2e suite deterministic: in `apps/web/e2e/fixtures.ts` route `https://tiles.openfreemap.org/**` to local fixtures (TileJSON, empty vector tile, empty glyph PBF) by default, keep any real-network check opt-in and outside the gate, and replace `waitForTimeout` in `smoke.spec.ts` and `follow.spec.ts` with polling on app signals per Constitution III (contradicts)
- [X] T078 Add a CI job in `.github/workflows/ci.yml` that builds and starts the composed stack (`docker compose up -d --wait`), installs Chromium and runs `pnpm e2e`, uploading the report on failure and tearing down always (actions pinned by SHA) per plan: merge gates / Constitution III (contradicts)
- [X] T079 Extend `apps/web/e2e/smoke.spec.ts` to compare Santa's position (within 1 km) and gift count with `getJourneyState` computed independently from `packages/route-data/data/route.json` at the fixed time, in both the 2D and the 3D view, per Constitution III / SC-002 (partial)
- [X] T080 Add `apps/web/e2e/http-contract.spec.ts` asserting the served contract from `contracts/http-api.md`: `/api/time` shape and `no-store`, `/config.json` keys and caching, `/healthz`, security headers (CSP, nosniff, Referrer-Policy, Permissions-Policy) on pages, API and errors, SPA fallback, immutable hashed route data and 404 `no-store` for missing hashed assets, per Constitution III / contracts (partial)
- [X] T081 Add an opt-in HTTPS mode to the single Caddy container (site address from an env var, default plain `:8080`; certificates in a volume; port mapping in `compose.yaml`; documented in `.env.example`, README and quickstart) so "Use my location" works from other devices with `docker compose up` alone, per FR-027 / US4/AC2 / Constitution V (partial)
- [X] T082 Mark the next stop on the map: a `next` feature-state (or layer) set from `state.nextStopIndex` in `apps/web/src/map/updateMap.ts`, styled apart from upcoming stops in both projections, with unit and e2e coverage, per FR-007 / US1/AC1 (partial)
- [X] T083 Scan the production linux/arm64 image in CI (`--load` the arm64 build and run `scripts/scan.sh` on it) in addition to the native image, per Constitution IV (partial)
- [X] T084 Include `pnpm audit --audit-level=critical` in the root `verify` script, per plan: audit in verify (contradicts)
- [ ] T085 Enforce merge gates locally with a lefthook `pre-push` job (`pnpm verify` and `pnpm build`), and protect `main` with the CI checks once the repository is on GitHub, per Development Workflow & Quality Gates (partial)
- [ ] T086 Run the remaining on-device T076 steps on the Raspberry Pi 5 (compose healthy, e2e from another machine, load test with `docker stats` under 1 GB, real-device frame rate and time to Santa) and record them in `quickstart.md`, per Constitution V / SC-001 / SC-004 / SC-006 (partial)
- [X] T087 Keep Santa's 2D marker on the path tip while in flight near the poles (apply the 82° marker clamp only at home, or record the rule in `data-model.md` "Path geometry"), per spec edge case: poles (partial)
- [X] T088 Make map rotation consistent across inputs: disable touch and keyboard rotation like drag-rotate (spinning the globe stays drag-pan), in `apps/web/src/map/useMaplibre.ts`, per FR-010 / T054 (partial)
- [X] T089 Publish store snapshots on clock-second boundaries in `apps/web/src/app/ticker.ts` so the countdown never skips a second, with a ticker unit test over 200 s of 60 Hz frames, per US3/AC1 (partial)
- [X] T090 Remove the `Date.now()` fallback in `startPreview` (`apps/web/src/app/store.ts`): refuse to start without a snapshot time, with a store test, per Constitution I / FR-006 (contradicts)
- [X] T091 Label the preview button "Watch preview" in `apps/web/src/panels/PreviewControls.tsx` (tests and e2e names follow), per US3/AC4 / T071 (partial)
- [X] T092 Update `research.md` R6 (pnpm row) to installing pnpm with `npm install -g pnpm@12.26.0` because Node 26 ships without Corepack, per plan: tooling decision (partial)
- [X] T093 Record the Principle IV verification (version, last release, licence, CVE status) in `research.md` R6 for `@maplibre/maplibre-gl-style-spec`, `@eslint/js`, `globals` and the `@types/*` packages, and correct the style-spec version note in R1, per Constitution IV (partial)
