# Implementation Plan: Festive Enhancements

**Branch**: `011-festive-enhancements` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/011-festive-enhancements/spec.md`

## Summary

Four display-only enhancements to the web app, none touching the journey simulation:

1. **Visited-city gifts**: a gift-picture symbol layer over visited stops in MapLibre (2D, and
   the 3D fallback), plus instanced 3D gift boxes drawn by the existing three.js custom layer in
   the globe. A pure "pop tracker" decides which arrivals pop (at most 3, under one second old).
2. **New sleigh team**: the downloaded sled and standing Santa GLBs are replaced by a sleigh,
   seated Santa, reins and gift sack built from three.js primitives in a new builder module
   (`sleighModel.ts`); reindeer GLB, gallop, Rudolph's nose and falling gifts stay. The flat
   `sleigh.svg` is redrawn to match.
3. **Christmas-lights trail**: the flown path is drawn with a `line-pattern` whose image (wire +
   4 bulb colours) is generated as pixels by a pure function and swapped in place with
   `map.updateImage` 4 times a second (twinkle + chase), plus a soft glow line underneath. Low
   quality uses one still frame.
4. **Festive interface**: new CSS palette tokens (red, green, gold on night blue), a bundled
   display font (`@fontsource/mountains-of-christmas`, Apache-2.0) for headings, CSS-only holly
   and candy-stripe panel decoration, and a pointer-transparent canvas snowfall with a snowflake
   toggle persisted in preferences (`snow`, default on), off under reduced motion or low quality.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 24 LTS for tooling

**Primary Dependencies**: React 19, MapLibre GL JS 6.20, three.js 0.187, zustand 5; new:
`@fontsource/mountains-of-christmas` (font files only, no runtime code)

**Storage**: `localStorage` view preferences (one new field `snow`)

**Testing**: Vitest (unit, pure modules and React components), Playwright (e2e against the
built app with an injected clock)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop + mobile); served by Caddy
container on Raspberry Pi 5

**Project Type**: web application (pnpm/Turborepo monorepo; this feature touches
`apps/web` and `packages/santa-core` prefs only)

**Performance Goals**: 60 fps laptop / 30 fps mid-range phone with all effects on
(Constitution VI); per-frame work allocation-free in the three.js layer

**Constraints**: display only (FR-029); recover after WebGL context loss (specs/010); no
runtime third-party font or image service; CC0 / permissive licences only

**Scale/Scope**: 340 stops (340 gift instances max), 1 trail, ≤ 80 snowflakes

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                       | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Deterministic simulation     | PASS   | Nothing changes in `@santa/core` journey code. Visited state comes from `state.stopsVisited`; gift colour is a function of stop index; pops are timed by real time (display) but chosen deterministically from arrivals. Snowfall uses a seeded RNG.                                                                                                                                                                               |
| II. Two views parity            | PASS   | Gifts: picture (2D) and boxes (3D). Sleigh: picture (2D) and model (3D), redrawn to match. Trail: same MapLibre layers in both projections. UI: view independent. No exception needed.                                                                                                                                                                                                                                             |
| III. Test-first critical paths  | PASS   | TDD for the pure modules: pop tracker, light pattern pixels/frames, gift colour + flat visibility, gift instance placement, snowfall simulation, preferences `snow` field, palette contrast, sleigh builder structure (seated Santa, reins endpoints, sack behind Santa). Three.js/MapLibre wiring and CSS are excluded (styling, third-party drawing). E2E covers gifts, trail animation, snow toggle, and sleigh model presence. |
| IV. Maintained, secure deps     | PASS   | One new dependency: `@fontsource/mountains-of-christmas` 5.3.0 (published 2026-07-19, Apache-2.0, no runtime code; 5.3.1 is still inside the lockfile minimum release age, so it is not used). `pnpm audit --audit-level=critical` gate stays. Removing two GLBs shrinks assets.                                                                                                                                                   |
| V. Pi container delivery        | PASS   | Static assets only; no server change.                                                                                                                                                                                                                                                                                                                                                                                              |
| VI. Simplicity, modern browsers | PASS   | No new service/package. Trail animation reuses MapLibre image updates instead of a custom WebGL layer; snowfall is one canvas.                                                                                                                                                                                                                                                                                                     |

**Post-design re-check**: PASS (no violations; Complexity Tracking empty).

## Project Structure

### Documentation (this feature)

```text
specs/011-festive-enhancements/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── ui-and-prefs.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
packages/santa-core/src/prefs/prefs.ts          # + snow field (default true, fallback true)

apps/web/
├── package.json                                 # + @fontsource/mountains-of-christmas
├── public/icons/sleigh.svg                      # redrawn top-down sleigh (FR-015)
├── src/
│   ├── app/store.ts                             # + snow, renderQuality, setters, persist
│   ├── app/App.tsx | Main.tsx                   # mount <Snowfall/>, SnowButton
│   ├── festive/
│   │   ├── palette.ts (+ .test.ts)              # palette tokens + WCAG contrast check
│   │   ├── snow.ts (+ .test.ts)                 # pure snowfall simulation (seeded)
│   │   ├── Snowfall.tsx                         # canvas overlay, pointer-events: none
│   │   └── SnowButton.tsx (+ .test.tsx)         # snowflake toggle
│   ├── map/
│   │   ├── layers.ts (+ test)                   # gift symbol layer, lights + glow layers
│   │   ├── giftMarkers.ts (+ .test.ts)          # gift colour, pop tracker, flat visibility
│   │   ├── giftIcons.ts                         # gift picture SVG data URLs per colour
│   │   ├── lights.ts (+ .test.ts)               # light-string pattern pixels per frame
│   │   ├── updateMap.ts (+ test)                # pops through the sink
│   │   ├── MapView.tsx                          # lights ticker, gift layer wiring, quality→store
│   │   └── model/
│   │       ├── layout.ts (+ test)               # team layout without sleigh/santa GLB sources
│   │       ├── sleighModel.ts (+ .test.ts)      # procedural sleigh, seated Santa, reins, sack
│   │       ├── visitedGifts.ts (+ .test.ts)     # pure per-instance placement (globe/mercator)
│   │       ├── sleighLayer.ts                   # uses sleighModel + instanced visited gifts
│   │       ├── gifts.ts                         # release point moved to the sack
│   │       ├── credits.ts (+ test), assets/CREDITS.md  # drop sled + santa entries
│   │       └── assets/{sleigh,santa}.glb        # deleted
│   ├── panels/About.tsx                         # font credit
│   └── styles/app.css                           # festive palette, font, decorations
└── e2e/festive.spec.ts                          # gifts, lights, snow toggle, sleigh parts
```

**Structure Decision**: keep the existing `apps/web` layout; new festive UI code gets its own
`src/festive/` folder, map-side logic stays in `src/map/` beside the layers it drives.

## Complexity Tracking

No violations.
