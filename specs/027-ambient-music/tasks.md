---
description: 'Task list for Ambient Festive Music with Faint Bells'
---

# Tasks: Ambient Festive Music with Faint Bells

**Input**: Design documents from `specs/027-ambient-music/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/audio-and-ui.md

**Tests**: TDD on critical paths (Constitution III).

## Phase 1: Setup

- [X] T001 Prepare the eight MP3 files in apps/web/src/audio/music/ (trimmed, -20 LUFS within 1 dB, true
      peak at most -1.5 dBTP, 160 kbit/s; research R2) and measure the results

## Phase 2: Foundational

- [X] T002 Failing tests, then `music` in packages/santa-core/src/prefs/prefs.ts (+ test): `true` on a
      first visit; "Missing or invalid in saved data: the parsed `sound` value" (FR-008, FR-009)
- [X] T003 `music` and `setMusic` in apps/web/src/app/store.ts (+ test), saved separately from `sound`
- [X] T004 `media-src 'self' blob:` in docker/nginx/security-headers.inc.template and
      apps/edge/src/headers.ts, with apps/web/e2e/http-contract.spec.ts and the edge tests (FR-018)

## Phase 3: User Story 1 - Pleasant music while watching (P1) MVP

**Goal**: music plays after the first gesture, everywhere, track after track.

**Independent Test**: before departure, one key press starts a track; view and zoom changes leave it alone.

- [X] T005 [P] [US1] Failing tests, then apps/web/src/audio/playlist.ts: seeded shuffled rounds, each track
      once per round, never the same twice in a row (FR-004)
- [X] T006 [P] [US1] apps/web/src/audio/musicTracks.ts and apps/web/src/audio/music/CREDITS.md, with
      apps/web/src/audio/musicTracks.test.ts: files, credits and CREDITS.md agree; total under 32 MB (SC-006)
- [X] T007 [US1] Failing tests, then apps/web/src/audio/musicPlayer.ts: nothing requested before unlock and
      wanted, fade in, preload 30 s and crossfade 5 s before the end, a late next track, pause and resume at
      the same place also while loading or crossfading, blocked play retried on the next gesture, failed
      tracks skipped, a failed round retried when wanted again, an interrupted context resumed,
      dispose (FR-002, FR-005, FR-007, FR-010,
      FR-011)
- [X] T008 [US1] Wire it in apps/web/src/audio/useSleighBells.ts: gestures, visibility, an interrupted
      context, the store, and the `music` debug field (FR-001, FR-003)
- [X] T009 [US1] apps/web/e2e/music.spec.ts: silent and nothing requested before the first gesture, then
      playing before departure and after a view switch; seed `music: false` in apps/web/e2e/fixtures.ts for
      the other specs

## Phase 4: User Story 2 - Turning music off and on (P1)

**Goal**: a separate, remembered switch.

**Independent Test**: toggle each button, reload, each choice holds.

- [X] T010 [US2] Failing tests, then apps/web/src/panels/MusicButton.tsx, in apps/web/src/app/Main.tsx and
      apps/web/src/panels/StatusView.tsx; rename apps/web/src/panels/SoundButton.tsx per the contract (FR-015)
- [X] T011 [US2] Layout in apps/web/src/styles/app.css for wide, medium and phone screens; the button in the
      overlap lists of apps/web/e2e/mobile.spec.ts, festive.spec.ts, notices.spec.ts and tappable.ts
- [X] T012 [US2] Off, on, reload and "earlier sound off" cases in apps/web/e2e/music.spec.ts

## Phase 5: User Story 3 - Bells that only complement (P2)

**Goal**: faint, occasional bells for both gift-bringers.

**Independent Test**: ten simulated minutes of flight keep the pauses, levels and share of time.

- [X] T013 [P] [US3] Failing tests, then apps/web/src/audio/bellPattern.ts (research R6), including under a
      third of the time ringing in ten minutes (FR-012, FR-013, SC-004); remove
      apps/web/src/audio/littleBell.ts and the loop in apps/web/src/audio/rhythm.ts
- [X] T014 [P] [US3] Failing tests, then `bellGain` in apps/web/src/audio/volume.ts (research R5), at least
      6 dB below the music at the closest (FR-014)
- [X] T015 [US3] Failing tests, then apps/web/src/audio/bellPlayer.ts plays the pattern for both voices, with
      arrival and departure cues from apps/web/src/audio/useSleighBells.ts
- [X] T016 [US3] Update apps/web/e2e/sleigh-bells-gifts.spec.ts and apps/web/e2e/jezisek.spec.ts

## Phase 6: User Story 4 - Credit to the composers (P3)

**Goal**: every track credited in About.

**Independent Test**: About lists all eight with source and licence links.

- [X] T017 [US4] Failing test, then the music list in apps/web/src/panels/About.tsx (FR-016)

## Phase 7: Polish

- [X] T018 [P] Music button in apps/web/src/guide/guideContent.ts (+ test) (FR-017)
- [X] T019 [P] README.md: feature list, credits, audio size rule
- [X] T020 Screenshots at 360x740, 740x360, 768x1024, 1280x720 and 1440x900; fix the layout
- [X] T021 Listen-free audio check in a real browser: record the output level of music
      and bells, the time from first gesture to music (SC-001) and the gap at a crossfade (SC-003)
- [X] T022 `pnpm verify`, the edge check, the full e2e suite; independent reviews of the audio core
      (T005-T008, T013-T015) and of the rest, then of the fixes, at most 3 rounds

## Dependencies & Execution Order

Phase 1 and 2 first. US1 before US2 (the button needs the player). US3 and US4 are independent of US2; US4
needs T006. Polish last.

## Parallel Example

T005 and T006 together; T013 and T014 together; T018 and T019 together.

## Implementation Strategy

MVP is US1 with US2; US3 and US4 follow in the same pull request.
