# Implementation Plan: Ambient Festive Music with Faint Bells

**Branch**: `027-ambient-music` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/027-ambient-music/spec.md`

## Summary

Eight recorded tracks play in shuffled order with crossfades, on two audio elements routed through the
bells' existing audio context. Each track is downloaded whole and played from a blob URL, because the
Cloudflare target answers range requests with 200 and Safari does not stream from such a server. The
sleigh-bell loop and the little bell's schedule are replaced by one shared "phrase and pause" pattern at
a faint level. A new `music` preference drives a new button.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict)

**Primary Dependencies**: React, zustand, MapLibre GL JS (existing); Web Audio and HTMLAudioElement. No
new packages.

**Storage**: localStorage preferences (`music` added)

**Testing**: Vitest with fakes; Playwright on the composed stack

**Target Platform**: latest two Chrome, Firefox, Safari (desktop and mobile); Pi 5 and Cloudflare Workers

**Project Type**: web application (pnpm monorepo)

**Performance Goals**: no main-thread work per frame for music; 60 fps unchanged

**Constraints**: nothing downloaded before the first gesture; no metered Worker requests; under 32 MB of
music; at most two tracks (about 11 MB compressed) held in memory

**Scale/Scope**: about 8 source files changed, 5 new, 8 audio files

## Constitution Check

| Principle | Status |
| --- | --- |
| I. Deterministic | PASS: music and bells never feed back into the journey; shuffle and pauses use a seeded, injected generator |
| II. Two views | PASS: the same sound in 2D, 3D and the status view |
| III. Test-first | PASS: playlist, player state machine, bell pattern and preferences are test-first; e2e asserts states, not timing |
| IV. Dependencies | PASS: none added; every recording is CC BY |
| V. Pi first, Cloudflare second | PASS: static files on both; CSP changed identically on both |
| VI. Simplicity | PASS: two bell schedulers become one; no streaming library |

Post-design re-check: PASS, no violations.

## Project Structure

### Documentation (this feature)

```text
specs/027-ambient-music/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/audio-and-ui.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
apps/web/src/audio/
├── music/              # 8 MP3 files + CREDITS.md
├── musicTracks.ts      # credits and URLs
├── playlist.ts         # shuffled rounds (pure)
├── musicPlayer.ts      # two decks, crossfade, pause/resume, failures
├── bellPattern.ts      # phrases and pauses for both voices (replaces rhythm.ts loop + littleBell.ts)
├── bellPlayer.ts       # plays the pattern
├── volume.ts           # + bellGain
└── useSleighBells.ts   # wires both players to the store, gestures and visibility
apps/web/src/panels/    # MusicButton.tsx, SoundButton.tsx, About.tsx, StatusView.tsx
apps/web/src/guide/guideContent.ts
apps/web/src/app/       # store.ts, Main.tsx
packages/santa-core/src/prefs/prefs.ts
docker/nginx/security-headers.inc.template, apps/edge/src/headers.ts
```

**Structure Decision**: existing monorepo layout; all audio code stays in `apps/web/src/audio`.

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected because |
| --- | --- | --- |
| Reviews per coherent diff (audio core; UI and docs), not per task | The tasks of one story touch the same few files | 22 separate reviews would see half-finished states |
