# Implementation Plan: Carols, a World-Sized Gift Count and Falling Gifts

**Branch**: `007-carols-gifts` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/007-carols-gifts/spec.md`

## Summary

Three increments over the existing pure journey core and the MapLibre + three.js app:

1. **World-sized gift count**: a route-data enrichment step rescales stop gifts to half of a cited
   world population figure (8.3 billion, UN WPP 2024) and stores over-land spans of every flown
   leg, computed against Natural Earth coastlines. `getJourneyState` adds in-flight gifts at a
   constant rate per over-land second, exact at the end and never decreasing (research R1-R5).
2. **Carols**: bundled public-domain military-band recordings played through Web Audio. The gain
   comes from a pure camera-to-Santa distance that is the same for 2D and 3D. Sound is on by
   default, unlocked by the first interaction, has a remembered toggle and pauses when the tab is
   hidden (R6-R8, R10).
3. **Falling gifts in 3D**: a pure, seeded, closed-form particle module (emission on a
   simulation-time grid, drag and gravity motion, fade and shrink) drawn by the existing sleigh
   custom layer from a small pooled set of meshes (R9).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 26 for tooling

**Primary Dependencies**: existing React 19, MapLibre GL JS, three.js, valibot, turf. **New**:
`@turf/boolean-point-in-polygon` as a **dev** dependency of `@santa/route-data` only (generation
time; same maintained turf family, v7.5.1 released 2026-12). Browser: Web Audio API (built in).

**Storage**: localStorage preference `sound` (existing prefs key)

**Testing**: Vitest (gift scaling, spans, journey counter including a whole-night monotonic sweep,
prefs, volume, policy, player with fakes, gift particles), Playwright e2e (counter in flight, audio
unlock, gain and toggle, gifts in 3D and not in 2D)

**Target Platform**: latest two Chrome/Firefox/Safari, desktop and mobile; Nginx on Raspberry Pi 5

**Project Type**: web application (pnpm/Turborepo monorepo)

**Performance Goals**: 60 fps laptop / 30 fps phone with gifts (SC-006): at most 36 (16 on low
quality) gifts of 2 meshes each, pooled, no per-frame allocation. Counter O(log n) per frame.

**Constraints**: Santa's state stays a pure function of `(route, year, instant)`; audio and gift
visuals are display only. Audio total ≤ 8 MB, lazy loaded. CSP unchanged (`default-src 'self'`
covers media).

**Scale/Scope**: route data change (gifts, 2 new fields); core: schema, parse, state, prefs, new
`journey/gifts.ts`; generator: new `enrich.ts`; web: new `audio/` (volume, policy, player,
credits, hook), `SoundButton`, gifts module plus layer wiring, About credits, store prefs.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                         | Status                    | Notes |
| --------------------------------- | ------------------------- | ----- |
| I. Deterministic simulation       | Pass                      | Gift count, `overLand` are pure functions of route data and instant; population and spans are versioned data (schema v2). Gift visuals use a seeded PRNG and a simulation-time emission grid; audio is display only. |
| II. 2D/3D parity                  | Pass (recorded exclusion) | Counter and carols in both views and the status view, same volume formula. Falling gifts are 3D only: recorded in spec Decisions and FR-021 (top-down 2D icon map cannot show falling objects). |
| III. Test-first on critical paths | Pass                      | TDD for scaling and rounding, span maths, counter (exact total, monotonic sweep, sea legs), schema v2, prefs, volume curve and distance, play policy, particle emission and pose. Three.js and Web Audio wiring are glue with fakes where they carry logic. |
| IV. Maintained, secure deps       | Pass                      | One dev-only turf module from an existing family. Natural Earth (public domain) and Commons recordings (US government works, public domain) are free for self-hosting and credited. |
| V. Pi, container-first            | Pass                      | Static assets only. Nginx already serves `/assets/` immutable. MP3 is not gzip-worthy. |
| VI. Simplicity, modern browsers   | Pass                      | No audio or physics library; closed-form motion; small pooled meshes. |

Post-design re-check: Pass. Complexity Tracking is empty.

## Key Design Decisions

See [research.md](./research.md).

1. **Population**: 8 300 000 000, cited, in route data (R1).
2. **Split**: 50% to stops by largest remainder, 50% in flight over land (R2).
3. **Land**: Natural Earth 10m spans as leg fractions along the real flown path, built at
   generation time (R3).
4. **Counter**: timeline prefix sums of land seconds, floor with an exact end (R4). Schema v2 (R5).
5. **Audio**: Web Audio gain over a streamed media element, unlocked on first gesture, paused when
   hidden, playlist with skip on error (R6, R7).
6. **Volume**: one camera-distance formula for both views, log falloff 1 600 to 40 000 km, squared
   (R8).
7. **Gifts**: simulation-time emission grid (6/s at stops, 1.5/s over land), closed-form drag and
   gravity in team space, 3 s fade and shrink, pool of 36, reduced-motion variant (R9).

## Project Structure

### Documentation (this feature)

```text
specs/007-carols-gifts/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/core-and-ui.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/route-data/
├── scripts/enrich.ts          # NEW: rescale gifts, world population, land spans
├── scripts/generate.ts        # calls enrich at the end
├── data/route.json            # regenerated (schema v2)
└── src/route-data.test.ts     # totals, spans sanity

packages/santa-core/src/
├── journey/gifts.ts (+test)   # NEW: scaling, span maths
├── journey/state.ts (+test)   # in-flight gifts, overLand
├── route/schema.ts, parse.ts (+test)   # schema v2
├── prefs/prefs.ts (+test)     # sound
└── test-utils/route-fixture.ts # v2 fields

apps/web/src/
├── audio/volume.ts (+test)    # NEW
├── audio/policy.ts (+test)    # NEW
├── audio/carolPlayer.ts (+test)  # NEW
├── audio/useCarols.ts         # NEW: ticker + camera probe → player
├── audio/cameraProbe.ts       # NEW: last map camera view
├── audio/credits.ts (+test), audio/assets/*.mp3, CREDITS.md   # NEW
├── panels/SoundButton.tsx (+test)  # NEW
├── panels/About.tsx           # carol, population, coastline credits
├── app/store.ts, Main.tsx     # sound pref, hook, button
├── map/MapView.tsx            # publish camera view
└── map/model/gifts.ts (+test), sleighLayer.ts   # NEW particles + drawing

apps/web/e2e/carols-gifts.spec.ts   # NEW; existing gift e2e updated for in-flight counting
```

**Structure Decision**: the count lives in `@santa/core` (shared by all views). Audio and
particles are web-only display code.

## Complexity Tracking

No violations.
