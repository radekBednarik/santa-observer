# Implementation Plan: Zoom Stays on the Followed Gift-Bringer

**Branch**: `026-follow-zoom-anchor` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/026-follow-zoom-anchor/spec.md`

## Summary

specs/005 already asked MapLibre to zoom around the centre while following on the globe, but
MapLibre ignores the option on a scroll handler that is already on, so the wheel kept zooming at
the pointer. The fix (1) turns the zoom handlers off and on again when the anchor changes, (2)
locks the camera centre onto the followed point inside every movement frame, through MapLibre's
`transformCameraUpdate` hook, so pinch, keys, double-click and long zooms stay on a moving
gift-bringer too, and (3) lets 2D zooms keep following, telling them apart from pans.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 toolchain

**Primary Dependencies**: MapLibre GL JS 6.20, React 19; no new dependencies

**Storage**: N/A

**Testing**: Vitest (`cameraControls.test.ts`, `follow.test.ts`), Playwright against the real
MapLibre handlers (`e2e/follow-zoom.spec.ts`)

**Target Platform**: Latest two Chrome, Firefox, Safari (desktop and mobile)

**Project Type**: Web application (monorepo; this change is in `apps/web` only)

**Performance Goals**: Unchanged; the hook adds one small calculation per movement frame

**Constraints**: Deterministic tests; `maplibre-gl` stays lazily loaded

**Scale/Scope**: About 80 lines in `cameraControls.ts`, `follow.ts`; one guide sentence

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Assessment |
|-----------|------------|
| I. Deterministic simulation | Not touched. PASS |
| II. 2D/3D parity | Both views get the same zoom rule; parity improves. PASS |
| III. Test-first | Unit tests first for anchor switching, centre lock and 2D input rules; one e2e per view. PASS |
| IV. Reuse, secure dependencies | Uses MapLibre's own hook, no new dependency. PASS |
| V. Pi and Cloudflare | No server or image change. PASS |
| VI. Simplicity | No new module; extends the follow controller. PASS |

Post-design re-check: unchanged, PASS.

## Project Structure

### Documentation (this feature)

```text
specs/026-follow-zoom-anchor/
├── plan.md
├── research.md
├── data-model.md
├── contracts/camera-input.md
├── quickstart.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/
├── src/map/cameraControls.ts     # re-arm zoom handlers; centre anchor in 2D too
├── src/map/follow.ts             # centre lock, 2D input rules
├── src/guide/guideContent.ts     # one sentence
└── e2e/follow-zoom.spec.ts       # new; follow.spec.ts updated
```

**Structure Decision**: Existing `apps/web` map module; no new source files.

## Complexity Tracking

None.
