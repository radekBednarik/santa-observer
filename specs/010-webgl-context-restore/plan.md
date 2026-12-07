# Implementation Plan: Santa Comes Back After the Browser Resets the Map's Graphics

**Branch**: `010-webgl-context-restore` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-webgl-context-restore/spec.md`

## Summary

On WebGL context loss MapLibre 6.20 destroys its style (custom layers included) and, on restore,
rebuilds the style from a serialized snapshot. Custom layers are not part of the snapshot
("cannot be restored after WebGL context loss"), feature state is lost, and the app is never told
that its wiring is stale: the 3D team stays "ready" in the app's eyes while it no longer exists,
so on the globe no Santa is drawn, and every frame throws while `map.style` is null.

The fix treats a loss and the following rebuild like a style reload:

1. `useMaplibre` reports `styleReady = false` on the map's `webglcontextlost` event and `true` on
   every `style.load`, plus a `styleGeneration` counter bumped on every `style.load`, so callers
   can tell a rebuilt style from the first one even if React batches the false/true pair.
2. `MapView`'s style-dependent effects depend on `styleGeneration` too. On loss their cleanups run
   (frame updates stop, FR-005); on rebuild they run again: journey layers (idempotent), a new
   map updater (starts dirty, so stop feature state and the path are re-applied), follow
   controller, view (no camera reset: the applied view is unchanged), basemap, imagery fade,
   camera controls, "My location" highlight.
3. On `webglcontextlost`, `MapView` resets the 3D team presentation to `idle` (unless `failed`)
   with a fresh state object, so a load in flight is discarded and the rebuilt style gets a new
   team through the normal first-display path (FR-001, FR-002, FR-003).
4. The sleigh layer no longer turns a context loss into a permanent model failure: MapLibre
   removes the layer on loss (its `onRemove` frees GPU resources), and MapView rebuilds it.

## Technical Context

**Language/Version**: TypeScript 6 (strict)

**Primary Dependencies**: React 19, MapLibre GL JS 6.20 (`webglcontextlost`,
`webglcontextrestored`, `style.load` map events), three.js; no new dependencies

**Storage**: N/A

**Testing**: Vitest + Testing Library (`useMaplibre.test.tsx` with the existing fake map),
Playwright e2e forcing a real loss and restore with the standard `WEBGL_lose_context` extension

**Target Platform**: Latest two Chrome, Firefox, Safari

**Project Type**: Web application (change confined to `apps/web`)

**Performance Goals**: Unchanged; nothing added per frame

**Constraints**: Deterministic tests; exactly one Santa visible (specs/003 FR-006)

**Scale/Scope**: Three source files, two test files

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Assessment |
|-----------|------------|
| I. Deterministic simulation | Not touched. PASS |
| II. 2D/3D parity | Same recovery path in both views; 3D team rebuilt only where it is shown (FR-006). PASS |
| III. Test-first | `useMaplibre` behaviour unit-tested first (red). Recovery proven end-to-end against the real browser path (`WEBGL_lose_context`), with expectations that poll observable state, not timing. PASS |
| IV. Reuse | Uses MapLibre's own restore and its events; no new dependency. PASS |
| V. Pi / containers | No change. PASS |
| VI. Simplicity | Reuses the effects' existing setup and cleanup instead of a separate restore routine. PASS |

Post-design re-check: PASS. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/010-webgl-context-restore/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/map-lifecycle.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/src/map/
├── useMaplibre.ts            # styleReady false on loss, styleGeneration on every style.load
├── useMaplibre.test.tsx      # unit tests for the above (written first)
├── MapView.tsx               # effects keyed on styleGeneration; reset 3D team on loss
└── model/sleighLayer.ts      # drop the context-loss -> permanent failure handler
apps/web/e2e/
└── context-restore.spec.ts   # new: 3D team and journey wiring back after loss and restore
```

**Structure Decision**: The recovery lives where the map's lifecycle already lives (`useMaplibre`
and `MapView` effects); no new module.

## Complexity Tracking

None.
