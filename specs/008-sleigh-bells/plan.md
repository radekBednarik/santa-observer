# Implementation Plan: Sleigh Bells Instead of Carols, and a Favicon

**Branch**: `008-sleigh-bells` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/008-sleigh-bells/spec.md`

## Summary

Replace the carol playlist with one short CC0 sleigh-bell shake that the app schedules on a beat
through Web Audio: a steady trot while Santa flies, an occasional soft jingle while he is parked at
a stop, silence otherwise. Everything around the sound stays: unlock on first gesture, distance
volume curve, smoothing, 2D/3D parity, status-view level, visibility pause, saved preference. The
rhythm (when the next shake sounds, how loud, at which pitch) is a pure, seeded function, tested
first. A Santa hat favicon (SVG plus a 180 px PNG for iOS) is added, and the CI e2e job's time
limit rises to 60 minutes.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node 24 LTS (`.nvmrc`)

**Primary Dependencies**: React + Vite (web app), Web Audio API (browser built-in). No new
packages.

**Storage**: Sound preference in the existing persisted app store (unchanged key).

**Testing**: Vitest (unit: rhythm, random, bell player with a fake audio context, credits, UI),
Playwright (e2e on the composed stack).

**Target Platform**: Latest two Chrome, Firefox and Safari (desktop and mobile); served by Nginx in
a container on a Raspberry Pi 5.

**Project Type**: pnpm/Turborepo monorepo; this feature touches only `apps/web` and CI.

**Performance Goals**: Scheduler work under 0.1 ms per tick; no audible clicks; 60 fps unaffected.

**Constraints**: Audio asset under 1 MB (SC-005); CSP unchanged (`connect-src 'self'` covers the
fetch of the sample); deterministic tests (seeded variation, injected timers and audio context).

**Scale/Scope**: One asset, ~4 new source modules replacing 2, UI wording, one favicon pair.

## Constitution Check

| Principle | Check | Status |
| --- | --- | --- |
| I. Deterministic, time-driven | The journey is untouched. Bell mode is derived from the journey phase; shake variation uses an explicit seeded generator (R3). | PASS |
| II. Two views parity | Audio is view-independent; volume keeps the shared camera-distance curve from specs/007. Favicon is page-level. | PASS |
| III. Test-first on critical paths | Rhythm, mode derivation, seeded random and the scheduler are TDD'd with fakes; e2e covers unlock, mode in flight vs at stop, button, favicon. | PASS |
| IV. Maintained, secure deps | No new dependency. Asset is CC0, credited. | PASS |
| V. Pi, container-first | Static assets only; image size shrinks (carol MP3s removed). | PASS |
| VI. Simplicity, modern browsers | Web Audio buffer sources only (no media element). One small scheduler. | PASS |

Post-design re-check: PASS (no new services, packages or infrastructure).

## Key Design Decisions

See [research.md](./research.md) for the full rationale.

1. **Asset (R1)**: cut one 0.8 s shake from Wikimedia Commons `File:Sleigh bells.wav` (CC0, by The
   Midnite Wolf), normalise, fade the tail, save as 16-bit mono 44.1 kHz WAV (~70 KB). A
   stdlib-only script in `scripts/` makes the cut reproducible.
2. **Playback (R2)**: fetch and decode the sample into an `AudioBuffer` after the first gesture;
   each shake is an `AudioBufferSourceNode` through a per-shake gain (accent/variation) into the
   master gain (distance volume, same 0.15 s smoothing as before). A look-ahead scheduler (timer
   tick every 50 ms, schedules up to 0.2 s ahead on the audio clock) gives a steady beat that does
   not depend on frame timing.
3. **Rhythm (R3)**: pure module. Modes `trot` (in flight: 0.44 s beat, about 2.3 shakes/s, timing
   jitter up to 6%, alternating strong/weak accent, gain jitter, pitch 0.96-1.04), `idle` (at a stop:
   gaps of 1.8-4.2 s, mean 3 s, gain 0.3-0.45 of the trot) and `silent`. Variation comes from a
   seeded mulberry32 generator. A mode change re-plans from "now", and a next-shake time that has
   fallen behind the audio clock is moved to "now", so no burst follows a pause or time jump.
4. **Stopping**: turning off fades the master gain to 0 (as before) and stops scheduling; scheduled
   sources are stopped once the fade ends. `pauseNow` (tab hidden) stops all sources at once.
5. **iOS unlock**: inside the gesture, resume the context and start a one-sample silent buffer;
   gesture listeners stay until the context reports `running` (kept from 007).
6. **Debug contract**: `window.__SANTA_AUDIO__` drops `track` and gains `mode`, `loaded` and
   `shakes` (count scheduled so far) for e2e (contracts/ui-and-debug.md).
7. **Favicon (R4)**: hand-drawn SVG Santa hat with a dark outline (legible on light and dark tab
   strips) in `public/favicon.svg`; `public/apple-touch-icon.png` (180 px) rendered from the SVG with
   Playwright's Chromium by a script. Links in `index.html` use the base path through Vite's
   `%BASE_URL%`.
8. **CI**: `timeout-minutes: 60` on the e2e job.

## Project Structure

### Documentation (this feature)

```text
specs/008-sleigh-bells/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/ui-and-debug.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/
├── index.html                       # favicon links
├── public/favicon.svg               # NEW Santa hat
├── public/apple-touch-icon.png      # NEW 180 px
├── src/audio/
│   ├── assets/sleigh-bell.wav       # NEW (carol MP3s removed)
│   ├── assets/CREDITS.md            # bell credit only
│   ├── credits.ts (+test)           # BELL_CREDIT
│   ├── random.ts (+test)            # NEW seeded generator
│   ├── rhythm.ts (+test)            # NEW pure beat planning
│   ├── bellPlayer.ts (+test)        # NEW replaces carolPlayer.ts
│   ├── useSleighBells.ts            # replaces useCarols.ts
│   ├── policy.ts, volume.ts, cameraProbe.ts   # unchanged logic
├── src/panels/SoundButton.tsx, About.tsx (+tests)
├── src/app/Main.tsx, store.ts       # hook rename, comments
└── e2e/sleigh-bells-gifts.spec.ts   # renamed from carols-gifts.spec.ts; favicon check
scripts/cut-sleigh-bell.py           # NEW reproducible asset cut
scripts/render-touch-icon.mjs        # NEW SVG -> PNG
.github/workflows/ci.yml             # e2e timeout 60
```

**Structure Decision**: Existing monorepo layout; the change is confined to `apps/web/src/audio`,
two panels, `index.html`/`public`, `scripts/` and CI.

## Complexity Tracking

No constitution violations to justify.
