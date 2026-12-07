# Implementation Plan: Animations Keep Running After Returning to the Tab

**Branch**: `009-fix-tab-return-freeze` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-fix-tab-return-freeze/spec.md`

## Summary

After a tab switch the busy catch-up (camera jump, new tiles and imagery) was judged by the
one-way rendering-quality monitor (specs/001 T074) as a slow device, which switched the app to low
quality for good; low quality holds the 3D team in a still pose, so the animations froze until a
reload. The fix gives the quality monitor a `resume()` step, called when the page becomes visible
again: it withdraws a slow-frame verdict and restarts the measurement with a fresh, unjudged
warm-up window, exactly like a page load. The reduced-motion preference is untouched. One small
change in `quality.ts`, one listener change in `MapView.tsx`, unit tests first, and a
deterministic e2e test driven by Playwright's fake clock.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 toolchain

**Primary Dependencies**: React 19, MapLibre GL JS 6.20, three.js (3D team); no new dependencies

**Storage**: N/A

**Testing**: Vitest (unit, `apps/web/src/map/quality.test.ts`), Playwright (e2e against the
composed stack, fake clock from `e2e/fixtures.ts`)

**Target Platform**: Latest two Chrome, Firefox, Safari (desktop and mobile)

**Project Type**: Web application (pnpm/Turborepo monorepo; this change is in `apps/web` only)

**Performance Goals**: Unchanged (60 fps laptop, 30 fps mid-range phone). A really slow device
draws in full quality for about 10 s after each return before dropping again (accepted in the
spec).

**Constraints**: Tests deterministic (no wall-clock or animation timing); no per-frame allocation
added.

**Scale/Scope**: ~20 lines of production code, two files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Assessment |
|-----------|------------|
| I. Deterministic, time-driven simulation | Not touched: the journey stays a pure function of time; only display quality changes. PASS |
| II. 2D/3D parity | One quality decision serves both views (FR-006). PASS |
| III. Test-first on critical paths | Quality monitor is the decision logic: unit tests written first (red, then green). E2E uses the fake clock to step frames, so no reliance on real animation timing. PASS |
| IV. Reuse, secure dependencies | No new dependency. PASS |
| V. Raspberry Pi, containers | No server or image change. PASS |
| VI. Simplicity | Extends the existing monitor with one method; no new module. PASS |

Post-design re-check (after Phase 1): unchanged, PASS. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/009-fix-tab-return-freeze/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── quality-monitor.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
apps/web/
├── src/map/
│   ├── quality.ts          # add resume(): withdraw slow verdict, restart with warm-up
│   ├── quality.test.ts     # unit tests for resume() (written first)
│   └── MapView.tsx         # visibilitychange: hidden -> pause(), visible -> resume()
└── e2e/
    └── tab-return.spec.ts  # new: busy return stays high; low verdict withdrawn on return
```

**Structure Decision**: Change confined to `apps/web/src/map` and one new e2e spec; the existing
monitor stays the single owner of the quality decision.

## Complexity Tracking

None.
