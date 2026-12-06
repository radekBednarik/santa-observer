# Implementation Plan: Satellite Imagery Basemap

**Branch**: `004-satellite-imagery` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-satellite-imagery/spec.md`

## Summary

Add a "Night map | Satellite" basemap switch that works in both the 2D map and the 3D globe.
Satellite imagery comes from EOX's free, key-less Sentinel-2 cloudless tiles (research R1),
added to the existing MapLibre style as a hidden raster layer under the borders and labels
(R2). Switching only toggles layer visibility and a few paint properties, so Santa's layers, the
3D sleigh model, the camera and all panels are untouched. The choice is a new field of the
device-local view preferences (R7). The imagery URL, attribution and max zoom are runtime
config with defaults (R4); the CSP gains the EOX origin (R5). Imagery tile errors raise their
own one-time notice (R6).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 for tooling

**Primary Dependencies**: existing React 19, Vite 8, MapLibre GL JS 6.20, zustand. **No new
dependencies.**

**Storage**: `localStorage` view preferences (existing key, one new field)

**Testing**: Vitest (prefs parsing, config parsing, basemap layer/paint plan, error classifier,
store), Playwright e2e on the composed stack with stubbed imagery

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; Nginx container on
Raspberry Pi 5 (arm64)

**Project Type**: web application (pnpm/Turborepo monorepo: `apps/web`, `packages/*`)

**Performance Goals**: 60 fps laptop / ≥ 30 fps mid-range phone in satellite mode (SC-006);
whole-globe imagery within 3 s on broadband (SC-002, about 20 JPEG tiles of ~20 KB at zoom 1-2)

**Constraints**: no map rebuild on switch (keeps 003 custom layer); no new origin except the
imagery one (FR-015); env values must pass the entrypoint's character check; base path respected

**Scale/Scope**: one raster source, one raster layer, one control, one preference field, three
config fields

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Status | Notes |
| --- | --- | --- |
| I. Deterministic simulation | Pass | Simulation untouched; basemap is pure presentation. |
| II. 2D/3D parity | Pass | One switch drives the single shared map in both views (FR-003). Status view (no map) hides the switch, as there is nothing to change (FR-014). |
| III. Test-first on critical paths | Pass | TDD for prefs parsing (data parsing), config parsing, store view-switching state, error classification. Paint values and CSS are styling (no unit tests); one e2e covers the switch, persistence and failure. |
| IV. Maintained, secure deps | Pass | No new dependency. Imagery is free, key-less, CC BY-NC-SA 4.0, attributed, swappable via config. |
| V. Pi, container-first | Pass | Three new env vars with defaults; still `docker compose up` only; no new service. |
| VI. Simplicity, modern browsers | Pass | Reuses the existing style, toggle styling and notice system; no new package or service. |
| Map data rule | Pass | Free for self-hosted non-commercial use, attributed (R3), swappable (R4). |

Post-design re-check: Pass (no violations; Complexity Tracking empty).

## Key Design Decisions

1. **Hidden raster layer, visibility toggle** (R2). `buildStyle` adds source `satellite`
   (`type: raster`, `tiles: [config.imageryUrl]`, `tileSize: 256`, `maxzoom:
   config.imageryMaxZoom`, `attribution: config.imageryAttribution`) and layer `satellite`
   (`visibility: none`) right after `land`. A pure `basemapPlan(basemap)` returns the layout
   visibility and paint values per layer id; `applyBasemap(map, basemap)` applies it. Night
   values are the style's own, so applying `night` is a no-op on a fresh map.
2. **Hybrid look** (spec decision). In satellite mode `water` and `park` are hidden; borders turn
   light (`#f2f6ff`, opacity 0.7); label halos get darker and wider for legibility over bright
   imagery. Journey layers are added after the style loads, so they always draw above.
3. **Store** gains `basemap` + `setBasemap`, restored in `ready()` and persisted with the other
   preferences. `MapView` applies the basemap on `styleReady` and on every change, and mirrors
   it as `data-basemap` on the container.
4. **Errors**: `bindMapErrorNotice` becomes kind-aware (`classifyMapError`), with independent
   once-flags for `map` and `imagery`; `useMaplibre` exposes `imageryFailed`, and `MapView`
   pushes `IMAGERY_NOTICE`.
5. **Config / Nginx**: `config.ts` parses the three new fields; `default.conf.template` renders
   them (max zoom as a JSON number); the entrypoint validates `IMAGERY_MAX_ZOOM`; the Dockerfile,
   `compose.yaml`, the Vite dev plugin and README document the defaults; `MAP_CONNECT_SRC`
   default gains `https://tiles.maps.eox.at`.

## Project Structure

### Documentation (this feature)

```text
specs/004-satellite-imagery/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/config-and-ui.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/santa-core/src/prefs/prefs.ts(+test)     # Basemap type, basemap field
apps/web/src/services/config.ts(+test)            # imageryUrl / imageryAttribution / imageryMaxZoom
apps/web/src/map/style.ts(+test)                  # satellite source + layer
apps/web/src/map/basemap.ts(+test)                # basemapPlan, applyBasemap (new)
apps/web/src/map/mapErrors.ts(+test)              # classifyMapError, per-kind once
apps/web/src/map/useMaplibre.ts                   # imageryFailed
apps/web/src/map/MapView.tsx                      # apply basemap, data-basemap, imagery notice
apps/web/src/app/store.ts(+test), notices.ts      # basemap state, IMAGERY_NOTICE
apps/web/src/panels/BasemapToggle.tsx(+test)      # new control
apps/web/src/app/Main.tsx, styles/app.css         # mount + position control
apps/web/vite.config.ts                           # dev config.json fields
apps/web/e2e/fixtures.ts, basemap.spec.ts, http-contract.spec.ts
docker/web/Dockerfile, docker/nginx/*, compose.yaml, README.md
```

**Structure Decision**: existing monorepo layout; shared preference parsing stays in
`@santa/core`, everything else in `apps/web` and the container files.

## Complexity Tracking

No violations.
