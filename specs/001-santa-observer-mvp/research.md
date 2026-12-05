# Research: Santa Claus Observer MVP

All versions, release dates and CVE status were verified on 2026-12-05 against the npm
registry, the GitHub Advisory Database and the upstream repositories (Constitution
Principle IV). "No critical CVE" refers to the latest version listed. Transitive dependencies
are gated by `pnpm audit --audit-level=critical` and an image scan.

## R1. 2D map and 3D globe rendering

- **Decision**: **MapLibre GL JS 6.x** (6.21.0, released 2026-12-04) for **both** views. 2D
  uses the `mercator` projection; 3D uses the `globe` projection with sky and atmosphere,
  switched at runtime with `map.setProjection()` on a single map instance.
- **Rationale**:
  - One engine means the same sources, layers, Santa marker and click handling serve both
    views. 2D/3D parity (Principle II, SC-002) is structural rather than tested-in.
  - Switching views is a projection change, not a re-mount, so it is fast (SC-003) and the
    camera and follow state carry over naturally.
  - BSD-3 licence, very active (releases weekly), and globe gets fixes in nearly every 6.x
    release.
- **Alternatives considered**:
  - CesiumJS 1.148: a superb 3D globe, but a second engine with its own layers, larger
    bundle, and default imagery tied to Cesium ion tokens. Parity would have to be enforced
    by tests across two engines.
  - globe.gl 2.46 (three.js): attractive visuals, but again a second engine, and it is
    less actively released (last release 2026-08).
- **Consequences**:
  - **WebGL2 is required** (MapLibre v6 throws `GPUInitializationError` otherwise). FR-015:
    if the globe projection fails, stay in mercator with a notice. If WebGL2 is unavailable
    altogether, render a non-blank status view (Santa's status, info panel, My location)
    with a notice, as required by constitution v1.1.0 Principle II.
  - v6 is ESM-only; maplibre-gl 6.20 uses style spec v26 (`@maplibre/maplibre-gl-style-spec`
    26.11), so the map style is authored against v26 expressions.

## R2. React integration with MapLibre

- **Decision**: a thin in-house `useMaplibre` hook (create map once, expose instance)
  instead of `react-map-gl`.
- **Rationale**: we need a single imperative map with frequent source updates, which is not
  React-friendly anyway. `react-map-gl` 8.1.3 is maintained, but has open issues relevant to
  us (#2591 default `maxBounds` crash, #2626 controlled-mode zoom). The wrapper we need is
  about 40 lines.
- **Alternatives considered**: `react-map-gl/maplibre` (maintained, v6 support since 8.1.2).
  Rejected for the reasons above; it can be adopted later without changing the domain code.

## R3. Basemap tiles

- **Decision**: default to the public **OpenFreeMap** vector tiles and fonts, with our own
  night-themed style (OpenMapTiles schema). The tile, glyph and attribution URLs are runtime
  config (`TILES_URL`, `GLYPHS_URL`, `MAP_ATTRIBUTION`).
- **Rationale**: free, no API key, no cookies, commercial use allowed (ToS 2026-11-24), works
  with globe projection in MapLibre. Required attribution: "OpenFreeMap © OpenMapTiles Data
  from OpenStreetMap" (FR-021). `docker compose up` works without downloading gigabytes of
  tiles onto the Pi.
- **Risk**: no SLA, and the service may be discontinued. Mitigation: config switch to a
  self-hosted OpenFreeMap or PMTiles extract (the OpenFreeMap tooling is MIT, with weekly
  planet builds). Tile failures leave Santa, path and panel visible with a notice (edge case).
- **Alternatives considered**: self-hosted PMTiles on the Pi (no external dependency, but a
  large download and a slower first setup; kept as an option). Commercial providers (need
  keys, rejected by Principle IV).

## R4. Trusted time (FR-006, SC-005)

- **Decision**: `GET /api/time` answered directly by **Caddy** using the
  `{time.now.unix_ms}` placeholder in a `respond` directive. The client takes 3 samples,
  picks the one with the lowest round-trip time, and anchors `server + rtt/2` to the
  monotonic clock (`performance.now()`), so later device clock changes do not move Santa.
  Samples time out after 5 s and implausible answers are ignored. It resyncs every 10 min and
  on visibility change, `pageshow`, `focus` and `online` (monotonic time may stall during
  sleep). If no sync has ever succeeded, it uses the device clock and shows a subtle "time
  not verified" notice; after one success, a failed resync keeps the last anchor.
- **Rationale**: millisecond-level accuracy is plenty (Santa moves under 1 km per second of
  error). Verified in Caddy source: `respond` bodies pass through the request-time replacer,
  which defines `time.now.unix_ms` and `env.*`. No application backend needed.
- **Alternatives considered**: Node/Fastify time endpoint (an extra container and runtime,
  YAGNI). HTTP `Date` header (1 s resolution, not always readable cross-browser).

## R5. Serving and runtime config

- **Decision**: one `web` container, **Caddy 2.11.9** on `caddy:2-alpine` (multi-arch,
  arm64v8). It serves the SPA, `route.json`, `/api/time`, `/config.json` (rendered from
  `{env.*}` placeholders) and `/healthz`, and sets security headers (CSP, nosniff,
  `Permissions-Policy: geolocation=(self)`).
- **Rationale**: tens of MB of RAM on the Pi (well under the 1 GB budget), automatic HTTP/2,
  and placeholders remove the need for a backend.
- **Notes**:
  - The official image runs as root. Our Dockerfile adds a `USER` (uid 10001), listens on
    `:8080` and makes `/data` and `/config` writable for that user.
  - Minimum Caddy 2.11.8 (Nov 2026 advisories, e.g. GHSA-r766-rf9f-588h, are fixed there).
- **Alternatives considered**: Nginx (needs `njs` or a sidecar for the time endpoint).
  Node static server (heavier, more dependencies).

## R6. Language, monorepo and tooling versions

| Tool | Version | Decision notes |
|------|---------|----------------|
| Node.js | 26.x (Active LTS since 2026-10-28) | Build and dev only; pinned in `.nvmrc` and the Docker build stage |
| pnpm | 12.26.x, installed with `npm install -g pnpm@12.26.0` | Workspaces. Node 26 no longer bundles Corepack, so pnpm is installed with npm (Dockerfile, README, quickstart) and pinned by `packageManager` |
| Turborepo (`turbo`) | 2.11.x | Task graph and cache; ships a linux-arm64 binary |
| TypeScript | **6.0.3** | See below |
| React / React DOM | 19.3.x | SPA only; React Server Components are not used (the 2025 RSC CVE does not apply) |
| Vite / @vitejs/plugin-react | 8.4.x / 6.3.x | |
| Vitest | 5.1.x | Unit and integration tests; `jsdom` 31 for the few component tests |
| @testing-library/react | 16.3.x | Component tests for view-switching and preview state |
| @playwright/test | 1.65.x | End-to-end smoke against the composed stack |
| Zustand | 5.1.x | UI state store (view, follow, mode, selection, area) |
| Valibot | 1.6.x | Route and preferences validation; tree-shakable, smaller than Zod for a browser bundle |
| @turf/distance, @turf/bearing, @turf/destination, @turf/helpers | 7.5.x | Great-circle math (see R8); MIT, 7.5.1 released 2026-12-01 |
| ESLint / typescript-eslint / Prettier | 10.16.x / 8.74.x / 3.10.x | |
| Trivy | 0.77.0, image pinned by digest | Image scan at the critical threshold |
| maplibre-gl | 6.20.x | Map and globe renderer (see R1). BSD-3-Clause; 6.20.0 released 2026-11-27 |
| autocannon | 9.0.x | SC-006 load test (`scripts/loadtest.mjs`); MIT, released 2026-11-06 |
| @maplibre/maplibre-gl-style-spec | 26.11.x (exact) | Validates the map style in a unit test; the version maplibre-gl 6.20 itself depends on. ISC; 26.11.0 released 2026-11-26 |
| @eslint/js / globals | 10.0.x / 17.15.x | ESLint flat-config presets. MIT; 10.0.1 released 2026-02-06 (the 9.x line was last released 2026-07-10) and 17.15.0 released 2026-12-01 |
| eslint-plugin-react-hooks | 7.1.x | Hooks lint rules for apps/web. MIT; 7.1.1 released 2026-04-17 |
| @testing-library/dom | 10.4.x | Peer of @testing-library/react. MIT; 10.4.2 released 2026-09-13 |
| lefthook | 2.2.x | Git hooks (pre-commit, pre-push). MIT; 2.2.4 released 2026-11-26 |
| @types/node, @types/react, @types/react-dom | 26.6.x, 19.3.x, 19.3.x | Type definitions (DefinitelyTyped, MIT; 26.6.11 released 2026-11-26, 19.3.3 released 2026-11-25, 19.3.0 released 2026-09-09) |

All direct dependencies above were checked at adoption against Principle IV: maintained (a
release within 12 months, not deprecated or archived), a licence compatible with self-hosted use,
and no known critical CVE (`pnpm audit --audit-level=critical`, part of `pnpm verify`).

**Pinned below the newest release (2026-12-05)**: `maplibre-gl ~6.20.0` and `lefthook ~2.2.4`
(and `@maplibre/maplibre-gl-style-spec` 26.11.0, the version maplibre-gl 6.20 depends on).
Their newest releases (6.21.0, 2.3.1) were less than 48 h old, and pnpm 12's minimum release
age guard is kept on rather than bypassed. Bump them once those releases have aged past the
guard. Only `lefthook` may run install scripts (`allowBuilds` in `pnpm-workspace.yaml`).

**TypeScript 6.0.3 rather than 7.0.x**: TS 7 (the native compiler) is stable on npm, but
typescript-eslint 8.74 declares support for `typescript <6.1.0`. Its TS 7 path needs 7.1
pre-releases. Vite and Vitest strip types without `tsc`, so the only cost of TS 6 is a
slower `tsc --noEmit`. We will move to TS 7 once typescript-eslint supports a stable 7.x.
This is tracked as a follow-up, not a constitution deviation.

**Trivy supply-chain note**: Trivy releases were compromised in March 2026
(GHSA-69fq-xp46-6x23, malicious v0.69.4 to v0.69.6). We pin 0.77.0 by image digest, never by
a mutable tag. Its vulnerability DB is still downloaded at scan time; that is accepted as a
residual risk because the DB is data and the scanner binary is pinned.

## R7. Route data source and generation

- **Decision**: `packages/route-data` holds a generator script and the committed
  `route.json`.
- **Source**: GeoNames `cities1000` (CC BY 4.0; credited in the About dialog and in
  `route.attribution`). `cities1000` rather than `cities15000`, so small Pacific capitals are
  included (e.g. Kiritimati at UTC+14, Funafuti, Alofi/Pago Pago at UTC-11).
- **Selection**: every country capital (feature code `PPLC`), plus the most populous cities,
  until each inhabited UTC offset is represented and the total is about 300 (200 to 400
  allowed).
- **Offsets**: computed by the generator for local midnight on 25 Dec of the generation year
  using `Intl.DateTimeFormat` with `timeZoneName: 'longOffset'`. There is no runtime
  time-zone database in the browser. Southern-hemisphere DST is captured because the offset
  is taken at that instant.
- **Scheduling within an offset group**:
  - Stops are ordered east to west (greedy nearest-neighbour seeded from the easternmost).
  - Arrivals are spread evenly across a window of
    `min(57 min, time until the next group's midnight minus 1 min)`.
  - This makes absolute arrivals strictly increasing by construction, even for 15-minute
    offset neighbours (e.g. +05:45 Nepal followed by +05:30 India) (FR-003, SC-008).
- **Gifts**: `round(population * 0.2)` (illustrative, per the spec's assumptions).
- **Timeline**: departure 24 Dec 10:00 UTC, last stops at UTC-11, return about 1 h later,
  for a total of about 27 h. At 600x the preview lasts about 2.7 min (SC-009).
- **Alternatives considered**: hand-curated list (error-prone across about 40 offsets).
  Natural Earth populated places (fewer small capitals, coarser time zones).

## R8. Great-circle motion

- **Decision**: position on a leg is
  `destination(a, distance(a,b) * f, bearing(a,b))` using `@turf/*` 7.5. Moving a distance
  along the initial bearing traces the great circle exactly, so no custom spherical
  interpolation code is needed. `f` is linear in time (constant speed per leg).
- **Drawing**: legs are densified every ~100 km with the same function, then longitudes are
  unwrapped (continuous beyond ±180) so MapLibre draws antimeridian crossings the short
  way.
- **Poles**: the first leg leaves from lat 90, where bearing is degenerate. We special-case
  it with the bearing at the pole defined toward `b.lon`, and test it. In 2D, Santa's marker and
  path are clamped to ±82° for display only (data-model.md "Path geometry").
- **Alternatives considered**: hand-written spherical interpolation (fine, but Principle IV
  prefers existing code). `d3-geo` `geoInterpolate` (exact, but slower release cadence).

## R9. Rendering loop and performance (SC-001, SC-004)

- **Decision**:
  - One `requestAnimationFrame` ticker reads `clock.now()` and computes `getJourneyState`
    (microseconds for about 300 stops via binary search on arrival times).
  - It updates a single-feature GeoJSON source for Santa every frame (`icon-rotate` from
    heading).
  - It updates the travelled-path source on leg change, plus a partial segment at most
    4 times per second.
  - React panels re-render once per clock second (countdowns; at most twice per real second
    during a fast preview), driven by a selector, not per frame.
- **Rationale**: keeps React out of the 60 fps path. Data volume is tiny. Visibility change
  resyncs the clock and recomputes state, so there is no replay of missed movement.
- **Bundle**: MapLibre is the largest dependency. It is code-split so the info panel renders
  first and the map loads in parallel (target: Santa visible under 3 s on broadband).

## R10. Testing strategy (Principle III)

- **TDD (tests first)**:
  - In `santa-core`: route parsing and validation, season year, journey state at all
    boundaries, antimeridian and polar legs, monotonic counters, preview clock,
    trusted-clock offset estimation, search and nearest stop, preferences parsing.
  - In `route-data`: invariants on the committed `route.json` (schema, unique ids, strictly
    increasing arrivals, every arrival within 59 min of local midnight, offset coverage).
- **Component tests (few)**: view switch keeps follow mode and selection; the preview is not
  offered while live; geolocation denial shows a message.
- **End-to-end smoke (Playwright)**: scenarios A to F in quickstart.md against
  `docker compose` with `/api/time` mocked and `page.clock` installed. Chromium is in the
  automated gate; Firefox and WebKit are run before release.
- **Not tested**: map style colours, layer paint properties, MapLibre internals, CSS layout
  (manual check at 360 px).
- **Load (SC-006)**: `scripts/loadtest.mjs` with `autocannon` 9 (MIT, maintained, audit clean),
  run from another machine on the LAN against the Pi. It models real visitors rather than
  saturating the server:
  - *Arrival*: 200 visitors load every first-visit file at once (page, scripts, styles,
    `/config.json`, route data, `/api/time`). Budget: p99 <= 1.5 s for a visitor to receive
    all of them one after another (half of SC-001's 3 s). The timing is pessimistic next to a
    browser fetching in parallel; the burst is gentler (one request in flight per visitor).
    Every visitor must receive every file. Each file's p99 is reported too.
  - *Watching*: 200 open connections request `/api/time` at 1/s each (about 600 times the
    app's real rate). Budget: p99 <= 250 ms, so the trusted clock (server time + rtt/2) stays
    within 125 ms.
  - Any connection error, timeout or non-2xx response fails. `--stress` adds a closed-loop
    capacity run without a budget.

## R11. Geolocation and privacy (FR-027 to FR-030)

- **Decision**: call `navigator.geolocation.getCurrentPosition` only on an explicit button
  press, with `enableHighAccuracy: false`, `timeout: 10 s`, `maximumAge: 1 h`. The
  coordinates go straight into `nearestStop`, and only the resulting stop id is kept (in
  memory and `localStorage`). Nothing is sent to the server. There is no analytics.
- **Rationale**: meets FR-030 without a privacy notice burden. `Permissions-Policy` limits
  geolocation to our own origin.
