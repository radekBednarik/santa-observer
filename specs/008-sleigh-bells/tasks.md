# Tasks: Sleigh Bells Instead of Carols, and a Favicon

**Input**: Design documents from `specs/008-sleigh-bells/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-and-debug.md

**Tests**: TDD on critical paths per Constitution III (rhythm, random, bell player, credits);
e2e for the deployed stack.

## Phase 1: Setup

- [X] T001 Raise the e2e job limit to `timeout-minutes: 60` in .github/workflows/ci.yml (FR-011)
- [X] T002 [P] Write stdlib-only `scripts/cut-sleigh-bell.py` (input: the Commons WAV; cut 6.545 s + 0.8 s, 5 ms fade-in, 0.45 s linear fade-out, peak 0.89, 16-bit mono 44.1 kHz) and produce apps/web/src/audio/assets/sleigh-bell.wav (research R1)

## Phase 2: Foundational

- [X] T003 [P] Test then implement seeded mulberry32 `createRng(seed)` with `next()` in [0, 1) in apps/web/src/audio/random.ts and random.test.ts (same seed, same sequence; different seeds differ)
- [X] T004 [P] Test then implement `bellMode({ play, phase })` returning `'trot' | 'idle' | 'silent'` (silent unless play; `in-flight` -> trot; `at-stop` -> idle) in apps/web/src/audio/rhythm.ts and rhythm.test.ts
- [X] T005 Test then implement `planShake(mode, previousTime, now, rng, index)` in apps/web/src/audio/rhythm.ts: trot interval 0.44 s ±6%, accent 1.0 / 0.72 ×(1 ± 0.08), rate 0.96-1.04; idle gap 1.8-4.2 s, gain 0.3-0.45, rate 0.94-1.02; time clamped to >= now; tests assert 90-180 trot shakes per 60 s, idle mean gap >= 1.5 s over 1000 shakes, determinism per seed (FR-003, FR-004, SC-001)
- [X] T006 Replace carol credits with a single `BELL_CREDIT` (file, url, title, author "The Midnite Wolf", sourceUrl, licence 'CC0 1.0', changes) in apps/web/src/audio/credits.ts; rewrite apps/web/src/audio/assets/CREDITS.md; update credits.test.ts to check the file exists, is listed, and the audio total is < 1 MB (FR-002, SC-005)

## Phase 3: User Story 1 + 3 - Sleigh bells near Santa, switchable (P1)

**Goal**: Bells replace carols with the same volume, unlock, visibility and preference behaviour.

**Independent Test**: Fake audio context: unlock, decode, shakes scheduled with distance gain; e2e
key press -> WAV fetched, `mode` trot, `shakes` grows; button toggles and persists.

- [X] T007 [US1] Test then implement `createBellPlayer(url, deps)` in apps/web/src/audio/bellPlayer.ts and bellPlayer.test.ts: unlock in gesture (create context, master gain, resume, silent one-sample buffer), fetch + decodeAudioData, look-ahead scheduler (tick 50 ms, schedule shakes before now + 0.2 s) using planShake, per-shake gain into master gain, `setGain` smoothing 0.15 s, `setMode`, `setPlaying(false)` fades 400 ms then stops sources, `pauseNow` stops all at once, `dispose`, failure -> `failed`, silent, no throw; state per data-model BellPlayerState; replan from now on mode change and after pause (no burst); drop references to ended sources so hours of play do not grow memory
- [X] T008 [US1] Replace apps/web/src/audio/useCarols.ts with apps/web/src/audio/useSleighBells.ts driving the bell player (mode from bellMode + shouldPlay, gain from volume.ts) and publishing `window.__SANTA_AUDIO__` per contracts/ui-and-debug.md; wire it in apps/web/src/app/Main.tsx
- [X] T009 [US1] Delete apps/web/src/audio/carolPlayer.ts, carolPlayer.test.ts and the three carol MP3s; move `isAudioSupported` to bellPlayer.ts and update imports (FR-001)
- [X] T010 [P] [US3] SoundButton title "Sleigh bells on" / "Sleigh bells off" in apps/web/src/panels/SoundButton.tsx (+ SoundButton.test.tsx); update carol comments in apps/web/src/app/store.ts, Main.tsx, map/MapView.tsx, panels/StatusView.test.tsx (FR-007); keep the persisted `sound` store key unchanged so an earlier "off" carries over
- [X] T011 [P] [US1] About dialog: replace `about-carols` with `about-bells` showing BELL_CREDIT in apps/web/src/panels/About.tsx and About.test.tsx
- [X] T012 [US1] Rename apps/web/e2e/carols-gifts.spec.ts to sleigh-bells-gifts.spec.ts and update the audio tests: WAV fetched after first key, `mode` 'trot' and `shakes` growing in flight, no carol request, button off/on persistence; update the first-visit.spec.ts comment

## Phase 4: User Story 2 - Rhythm follows motion (P2)

**Independent Test**: e2e at Khartoum stop -> `mode` idle; rhythm unit tests for switching.

- [X] T013 [US2] Unit test in bellPlayer.test.ts: switching trot -> idle -> trot replans within 0.3 s on the audio clock and no shake is scheduled in the past (SC-004)
- [X] T014 [US2] e2e in apps/web/e2e/sleigh-bells-gifts.spec.ts: at AT_KHARTOUM after a key press `mode` is 'idle'; before departure `mode` is 'silent'

## Phase 5: User Story 4 - Favicon (P3)

- [X] T015 [P] [US4] Draw apps/web/public/favicon.svg (Santa hat, dark outline, white band and pompom, 64 x 64 viewBox)
- [X] T016 [US4] Write scripts/render-touch-icon.mjs (Playwright Chromium) and produce apps/web/public/apple-touch-icon.png at 180 x 180 on a dark-green background
- [X] T017 [US4] Add `<link rel="icon" type="image/svg+xml" href="%BASE_URL%favicon.svg">` and `<link rel="apple-touch-icon" href="%BASE_URL%apple-touch-icon.png">` in apps/web/index.html; e2e check both resolve with 200 under the base path in apps/web/e2e/sleigh-bells-gifts.spec.ts (FR-010, SC-006)

## Phase 6: Polish

- [X] T018 Update README.md and any docs that mention carols
- [X] T019 Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, build, and e2e on the composed stack; fix failures
- [X] T020 Manual listen check per quickstart.md (beat, idle jingle, button). Done objectively: the served WAV decodes in Chromium and an OfflineAudioContext render of the trot shows a clean accented beat every 0.44 s; idle and button behaviour are covered by e2e

## Dependencies

- T001, T002 independent. T003/T004 parallel; T005 needs T003+T004. T006 needs T002.
- T007 needs T005, T006. T008 needs T007. T009 after T008. T010/T011 parallel after T006/T009.
- T012-T014 need T008. T015-T017 independent of audio. Polish last.

## Parallel Example

```text
T002, T003, T004, T015 together; then T010 + T011 together.
```

## Implementation Strategy

MVP = Phases 1-3 (bells replace carols with unchanged controls). Then motion-following rhythm
checks (US2), favicon (US4), polish.

## Phase 7: Convergence

- [X] T021 Make the e2e trot check independent of the audio clock: assert `mode` 'trot' and at least one scheduled shake in apps/web/e2e/sleigh-bells-gifts.spec.ts, leaving beat spacing to bellPlayer.test.ts per Constitution III (contradicts)
- [X] T022 Report `supported: false` in `window.__SANTA_AUDIO__` once the sample has failed, in apps/web/src/audio/useSleighBells.ts, per data-model BellPlayerState (partial)
