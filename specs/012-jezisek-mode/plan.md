# Implementation Plan: Ježíšek Mode

**Branch**: `012-jezisek-mode` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/012-jezisek-mode/spec.md`

## Summary

A second gift-bringer, Ježíšek, chosen with a persisted two-option switch. The core idea: **Ježíšek
is a derived route**. `@santa/core` gains `bringerRoute(route, bringer)`, which returns Santa's
route unchanged for `'santa'` and, for `'jezisek'`, a memoised, frozen copy with home = Bethlehem,
a 360-minute schedule shift and empty land spans on the two home legs. Every time function
(`departureUtc`, `arrivalUtc`, `returnUtc`, `getJourneyState`, `areaStatus`, `travelledPath`, preview
bounds) already takes a `Route`, so the whole app follows Ježíšek by swapping the active route
in the store. No journey code is duplicated.

Display work in `apps/web`, keyed by the active bringer:

1. **Figure**: a new primitive-built three.js group (`jezisekModel.ts`): child in a white robe,
   golden hair, gold halo, small cloud, two angels with wings, and a soft additive glow. The
   existing custom layer swaps between the sleigh team and this group. Falling and visited 3D
   gifts use a soft white/cream/gold palette. A new flat `jezisek.svg` is used in 2D and as the
   fallback.
2. **Trail**: a "golden stardust" `line-pattern` image generated in code (white-gold ribbon plus
   sparkles that twinkle and drift), animated through the same `updateImage` animator as the
   lights. A warm-white glow sits underneath.
3. **Sound**: one bell player with two voices: the existing sleigh-bell loop, and a "little bell"
   voice that strikes a synthesised CC0 clip on a pure, seeded strike schedule (soft rings in
   flight, 3 strikes on arrival, 8 s arrival rate limit).
4. **Texts and theme**: a `bringer.ts` text table plus a `useBringer()` hook for every panel
   string. A `data-bringer` attribute on `<html>` switches CSS custom properties to a night-blue,
   white and gold palette, with a star ornament replacing the holly.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 24 LTS for tooling

**Primary Dependencies**: React 19, MapLibre GL JS, three.js, zustand (all existing); no new
dependencies

**Storage**: `localStorage` view preferences (one new field `bringer`)

**Testing**: Vitest (core + pure web modules + React components), Playwright e2e (injected clock)

**Target Platform**: latest two Chrome, Firefox, Safari (desktop + mobile); Caddy on Raspberry Pi 5

**Project Type**: web application (pnpm/Turborepo monorepo): `packages/santa-core` and `apps/web`

**Performance Goals**: 60 fps laptop / 30 fps mid-range phone (Constitution VI); per-frame work
in the three.js layer stays allocation-free

**Constraints**: Santa's mode unchanged (FR-022); context-loss recovery (specs/010); no runtime
third-party services; no downloaded models; audio budget 1 MB

**Scale/Scope**: 340 stops, 2 bringers, 1 trail, ≤ 36 falling gifts

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                       | Status | Notes                                                                                                                                                                                                                                                                                                        |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I. Deterministic simulation     | PASS   | Journey state stays a pure function of (route, year, instant). The bringer is an explicit input through the derived route, and the schedule shift is plain UTC arithmetic. Bell strike variation uses an injectable seeded RNG.                                                                                    |
| II. Two views parity            | PASS   | Figure: 3D group plus a 2D picture. Trail, visited gifts and texts are the same in both views. Falling gifts stay 3D only, the existing recorded exception from specs/007.                                                                                                                                      |
| III. Test-first critical paths  | PASS   | TDD for: `bringerRoute` and the shifted times (all sampled instants, date line, home legs), prefs `bringer`, store switching (route swap, preview carry-over), stardust frames, the little-bell strike schedule, bringer texts, palette contrast for both themes, and the figure builder structure. Three.js/CSS wiring excluded. E2E: toggle, persistence, times, figure parts, trail. |
| IV. Maintained, secure deps     | PASS   | No new dependency. The bell clip is synthesised by a committed script and dedicated CC0.                                                                                                                                                                                                                      |
| V. Pi container delivery        | PASS   | Static assets only; no server change.                                                                                                                                                                                                                                                                        |
| VI. Simplicity, modern browsers | PASS   | The derived route avoids a second journey engine. The theme is CSS custom properties. The animators and the custom layer are reused.                                                                                                                                                                          |

**Post-design re-check**: PASS (no violations; Complexity Tracking empty).

## Project Structure

### Documentation (this feature)

```text
specs/012-jezisek-mode/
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
packages/santa-core/src/
├── route/schema.ts                # + optional scheduleShiftMinutes (0..720)
├── route/times.ts (+ test)        # base instant shifted by scheduleShiftMinutes
├── bringer/bringer.ts (+ test)    # Bringer type, BETHLEHEM, bringerRoute() (memoised, frozen)
├── prefs/prefs.ts (+ test)        # + bringer field (default/fallback 'santa')
├── clock/preview.ts (+ test)      # + optional atUtc/speed/paused start options
└── index.ts                       # exports

apps/web/
├── scripts/make-little-bell.ts    # synthesises src/audio/assets/little-bell.wav (CC0)
├── public/icons/jezisek.svg       # flat top-down child with halo on a cloud
├── src/
│   ├── app/store.ts (+ test)      # baseRoute, bringer, setBringer (route swap, preview carry-over)
│   ├── app/ticker.ts (+ test)     # setRoute(route)
│   ├── app/Main.tsx               # runtime keyed by base route; BringerToggle; theme attribute
│   ├── bringer/
│   │   ├── bringer.ts (+ test)    # texts per bringer (name, possessive, home, sound label)
│   │   ├── useBringer.ts          # hook: active bringer + texts
│   │   └── BringerToggle.tsx (+ test) # two-option switch, "Gift-bringer" group
│   ├── festive/palette.ts (+ test)# + SACRAL_PALETTE, contrast for both
│   ├── panels/*.tsx               # texts through useBringer (Countdown, InfoPanel, Summary,
│   │                              #   StopDetails, MyLocation, StatusView, Follow/Chase/Sound,
│   │                              #   About, Notices)
│   ├── audio/
│   │   ├── littleBell.ts (+ test) # pure strike schedule (flying rings, arrival strikes, limit)
│   │   ├── bellPlayer.ts (+ test) # + second voice: little-bell strikes from its schedule
│   │   ├── useSleighBells.ts      # voice by bringer, arrival detection
│   │   ├── credits.ts (+ test)    # + LITTLE_BELL_CREDIT
│   │   └── assets/little-bell.wav, CREDITS.md
│   ├── map/
│   │   ├── stardust.ts (+ test)   # stardust pattern frames (pixels), still frame
│   │   ├── giftIcons.ts (+ test)  # + soft palette icons
│   │   ├── layers.ts (+ test)     # images for both bringers; applyBringerStyle(map, bringer)
│   │   ├── MapView.tsx            # bringer-aware animator, icons, model getBringer
│   │   └── model/
│   │       ├── jezisekModel.ts (+ test) # child, halo, cloud, angels, glow (primitives)
│   │       ├── jezisekAnimation.ts (+ test) # float bob, wing beat, still under reduced motion
│   │       ├── gifts.ts (+ test)  # palette + release point per bringer
│   │       └── sleighLayer.ts     # swaps team/Ježíšek group; recolours gifts per bringer
│   └── styles/app.css             # :root[data-bringer='jezisek'] tokens, star ornament
└── e2e/jezisek.spec.ts            # toggle, persistence, times, figure, trail, texts, theme
```

**Structure Decision**: core gets a small `bringer/` module beside `journey/`, so bringer-specific
journey data lives in the shared package (Principle II). The web app gets `src/bringer/` for the
switch, texts and hook; display pieces stay in `map/`, `audio/` and `festive/`, next to their
Santa counterparts.

## Complexity Tracking

No violations.
