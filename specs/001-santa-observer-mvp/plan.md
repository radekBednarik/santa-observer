# Implementation Plan: Santa Claus Observer MVP

**Branch**: `001-santa-observer-mvp` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-santa-observer-mvp/spec.md`

## Summary

A browser app that shows Santa's Christmas Eve journey live on a 2D world map and a 3D globe,
with pre/post-journey states, a sped-up public preview, and a privacy-preserving "My
location" ETA.

**Technical approach**:

- A pure, clock-injected domain package (`@santa/core`) computes Santa's state from a
  versioned, year-independent `route.json` and the current UTC time.
- A React SPA renders that state with **one MapLibre GL JS 6 map** that switches between
  the `mercator` (2D) and `globe` (3D) projections, so both views share every layer.
- A single **Caddy** container on the Raspberry Pi 5 serves the app, the route data, runtime
  config and a trusted `/api/time` endpoint. There is no application backend.

## Technical Context

**Language/Version**: TypeScript 6.0.3 (strict) on Node.js 26 LTS for build and dev
tooling; ES2022 in the browser

**Primary Dependencies**:

- Map and UI: React 19.3, MapLibre GL JS 6.21
- State and validation: Zustand 5.1, Valibot 1.6
- Geo math: `@turf/distance`, `@turf/bearing`, `@turf/destination` 7.5
- Build and monorepo: Vite 8.4, Turborepo 2.11, pnpm 12
- Serving: Caddy 2.11.9

See [research.md](research.md) R6 for verification.

**Storage**:

- Static, versioned `route.json`, committed and generated from GeoNames.
- Browser `localStorage` for view preferences only.
- No server-side storage.

**Testing**: Vitest 5 (unit and integration, `jsdom` for a few component tests), Playwright
1.65 (end-to-end smoke against the composed stack), `pnpm audit` and Trivy 0.77 (pinned by
digest) for security gates

**Target Platform**:

- Clients: latest two versions of Chrome, Firefox and Safari, desktop and mobile; WebGL2
  required for the map.
- Server: Raspberry Pi 5, `linux/arm64`, Docker Compose v2.

**Project Type**: Web application (static SPA plus shared domain library in a pnpm/Turborepo
monorepo)

**Performance Goals**:

- Santa visible within 3 s on broadband (SC-001).
- 60 fps on a recent laptop and at least 30 fps on a mid-range phone (SC-004).
- View switch under 2 s (SC-003).
- 200 concurrent viewers on the Pi (SC-006).

**Constraints**:

- Whole stack under 1 GB RAM idle on the Pi (expected well under 100 MB).
- No API keys or secrets in the browser.
- Exact location never leaves the device.
- Works with the device clock off by up to 24 h.

**Scale/Scope**: About 300 stops, one route per year, a handful of screens (map, info panel,
stop details, My location, preview controls), and friends-and-family traffic

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Pre-research | Post-design |
|-----------|------|--------------|-------------|
| I. Deterministic, time-driven simulation | State is a pure function of `(route, UTC instant)`; clock injectable; UTC math; edge cases tested; route is validated data | ✅ Planned | ✅ `getJourneyState(route, year, now)`, `Clock` interface with Trusted, Fixed and Preview implementations; boundary rules in data-model.md; route schema plus invariants |
| II. One journey, two views | Both views consume shared core; context kept on switch; 3D failure falls back to 2D | ✅ Planned | ✅ Single MapLibre instance with projection switch, so the same layers serve both views; follow and selection live in a shared store; globe failure falls back to mercator; no WebGL2 at all gives the non-blank status view required by constitution v1.1.0 |
| III. Test-first on critical paths | TDD for core logic, route, clocks, contracts, view-switch state; no tests for trivial code; e2e smoke; deterministic tests | ✅ Planned | ✅ Test scope listed in research R10; e2e mocks `/api/time` and uses `page.clock` |
| IV. Maintained, secure dependencies | Release within 12 months; no critical CVE; no paid keys; lockfile committed | ✅ Verified 2026-12-05 | ✅ All direct dependencies verified (R6); Trivy pinned by digest after the 2026 compromise; OpenFreeMap needs no key; `pnpm audit --audit-level=critical` in `pnpm verify` |
| V. Raspberry Pi 5, container-first | arm64 images; `docker compose up` only; under 1 GB; non-root; health checks; env config | ✅ Planned | ✅ One `caddy:2-alpine`-based image (arm64), uid 10001, `:8080`, `/healthz` health check, `/config.json` from env vars, `.env.example` |
| VI. Simplicity, modern browsers | Latest two browser versions; justify new components; 60/30 fps target | ✅ Planned | ✅ One container, one app, two packages; no backend runtime (Caddy placeholders replace it); no polyfills |

**Technology & Platform Constraints**: all met. The constitution names "CesiumJS or a
three.js-based globe" only as examples; MapLibre's globe projection is a maintained WebGL
globe and was selected during planning as Principle IV and the constitution allow.

**Development Workflow**: the per-task loop (TDD, then local gates, then an independent
reviewer sub-agent, with at most 3 review rounds) applies to every task generated by
`/speckit-tasks`. Merge gates (build, lint, typecheck, tests, audit, arm64 image build, image
scan) run per task and in CI; ESLint and Prettier run in a pre-commit hook and in CI.

**Constitution version checked**: 1.1.0 (re-checked after the Principle II amendment from
`/speckit-analyze` finding C1).

**Result**: PASS. No violations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-santa-observer-mvp/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── http-api.md          # /api/time, /config.json, /data/route.json, /healthz
│   ├── route.schema.json    # route.json JSON Schema (v1)
│   └── santa-core-api.md    # public API of @santa/core
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
apps/
└── web/                          # React + Vite SPA (@santa/web)
    ├── index.html
    ├── public/
    │   └── icons/                # Santa sleigh sprite, stop markers
    ├── src/
    │   ├── main.tsx
    │   ├── app/                  # App shell, Zustand store, ticker (rAF loop)
    │   ├── map/                  # useMaplibre hook, style builder, sources/layers,
    │   │                         # projection switch, follow camera, stop click
    │   ├── panels/               # InfoPanel, Countdown, StopDetails, Summary,
    │   │                         # MyLocation, PreviewControls, Notices
    │   ├── services/             # timeSync (fetch /api/time), config loader,
    │   │                         # route loader, geolocation, preferences storage
    │   └── styles/
    ├── e2e/                      # Playwright scenarios A–F (quickstart.md)
    ├── vite.config.ts            # dev middleware serves /api/time and /config.json
    └── playwright.config.ts

packages/
├── santa-core/                   # @santa/core: pure domain logic (no DOM)
│   └── src/
│       ├── route/                # schema (Valibot), parseRoute, derived times, seasonYear
│       ├── journey/              # getJourneyState, travelledPath, remainingStops
│       ├── geo/                  # turf wrappers, densify, unwrapLongitudes, pole handling
│       ├── clock/                # Fixed, Trusted, Preview clocks
│       ├── location/             # searchStops, nearestStop, areaStatus
│       └── prefs/                # parse/serialize view preferences
│       # tests colocated as *.test.ts
└── route-data/                   # @santa/route-data
    ├── scripts/generate.ts       # GeoNames cities1000 -> route.json
    ├── data/route.json           # committed, reviewed output
    └── src/route-data.test.ts    # invariants on committed route.json

docker/
└── web/
    ├── Dockerfile                # node:26-alpine build stage -> caddy:2-alpine runtime, USER 10001
    └── Caddyfile                 # SPA, /api/time, /config.json, /healthz, headers

compose.yaml                      # single `web` service, healthcheck, port 8080
.env.example                      # WEB_PORT, TILES_URL, GLYPHS_URL, MAP_ATTRIBUTION
package.json                      # root scripts: dev, build, verify, test, e2e, audit, scan
pnpm-workspace.yaml
turbo.json
tsconfig.base.json
eslint.config.js
.nvmrc                            # 26
```

**Structure Decision**: a pnpm/Turborepo monorepo with one deployable app (`apps/web`) and
two packages.

- `packages/santa-core` is the single source of truth for journey logic, shared by both views
  and by the route generator (Principle II).
- `packages/route-data` keeps generated data and its invariant tests separate from runtime
  code.
- Shared TypeScript and ESLint config live at the root rather than in extra config packages
  (Principle VI).
- Container and serving config live in `docker/web/`, orchestrated by the root
  `compose.yaml`.

## Key Design Decisions

1. **One map, two projections** (R1): `view: '2d' | '3d'` maps to
   `setProjection({ type: 'mercator' | 'globe' })`. Sky and atmosphere are only enabled in
   globe. If the switch throws, the app reverts to mercator and shows a notice (FR-015).
2. **React stays out of the frame loop** (R9): the ticker updates map sources imperatively
   each frame. The store exposes a 1 Hz snapshot for panels.
3. **Modes as clocks** (data-model): live mode uses `TrustedClock`, preview uses
   `PreviewClock`. Everything downstream is identical, which satisfies FR-024 by
   construction.
4. **Season year from UTC year** (data-model): countdown, live and summary states fall out
   of one rule with no configuration.
5. **No backend runtime** (R4, R5): Caddy placeholders provide `/api/time` and env-driven
   `/config.json`.

## Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| OpenFreeMap public instance unavailable on Christmas Eve | Basemap missing | Santa, path and panel still render with a notice; `TILES_URL` switch to self-hosted tiles documented |
| Headless WebGL2 flaky in CI | E2E instability | Chromium with SwiftShader for gating; map assertions use the app's exposed journey state, not pixels |
| GeoNames lacks a small UTC+14 or UTC-11 settlement | Timeline starts or ends early | Generator test asserts offset coverage; manual override list for those stops |
| Globe performance on low-end phones | Under 30 fps | Reduce densification and disable atmosphere on `prefers-reduced-motion` or low FPS; 2D always available |
| typescript-eslint support for TS 7 lags | Stuck on TS 6 | TS 6.0.3 is maintained; migrate when supported (follow-up) |

## Complexity Tracking

No constitution violations. Nothing to justify.
