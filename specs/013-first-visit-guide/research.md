# Research: First-Visit Guide

## R1 – Feature inventory (what "do not omit any functionality" covers)

Taken from the current code (2026-12-09). Each line is a guide item; brackets say when it applies.

- Panels: countdown with Watch preview [pre-departure, live mode]; live details (stop, next stop,
  arrival, stops visited, gifts) [in-flight / at-stop]; summary with Watch preview [returned].
- Map (map view only): pan by drag; zoom with wheel / pinch and double-click / double-tap;
  keyboard arrows and +/− when the map has focus [mouse]; 2D map / 3D globe switch.
- Globe [globe available]: turn and tilt with right-drag or Ctrl-drag or Shift + arrows [mouse],
  two-finger twist / drag [touch]; compass "Reset view to north".
- Stops [map view]: click / tap a stop for details; close with × or Esc; tap elsewhere to close.
- Following [map view]: Follow {name}; moving the 2D map stops following; on the globe while
  following, a drag or the arrow keys orbit around him [globe]; Behind {name} [globe], a hand turn
  ends it.
- My location [all views]: search a city (arrows + Enter, or tap); Use my location (nearest stop,
  on the device); arrival time and distance; Clear.
- Settings: Night map / Satellite [map view]; Gift-bringer Santa / Ježíšek [all]; sound [audio
  supported] (plays while he is out, after the first tap or key, louder when closer); snowfall
  [all]; notices × [all]; About [all]; How to use [all]; choices remembered.
- Preview [running preview]: 1x / 60x / 600x, Pause / Resume, Restart, Exit preview; the real
  departure ends it.

Not covered (spec Assumptions): load-error "Try again", MapLibre attribution toggle, reduced
motion (no switch exists).

## R2 – Modal mechanism

- **Decision**: native `<dialog>` with `showModal()`, as the About dialog does.
- **Rationale**: top layer, inert background, focus moved in, Esc closes (fires `cancel` then
  `close`), browsers restore focus to the previously focused element. Zero dependencies.
- **Alternatives**: a focus-trap library or custom overlay (more code, Principle IV/VI).
- jsdom lacks `showModal`; component tests stub it (the About tests already do, see
  `panels/About.test.tsx`).

## R3 – One close path

- **Decision**: remember the version in the dialog's `close` event handler. × (form
  `method="dialog"`), Done (same) and Esc all end in `close`, so "any close counts" (FR-004) holds
  by construction.
- **Alternatives**: per-button handlers (easy to miss Esc).

## R4 – Storage format

- **Decision**: key `santa-observer:guide:v`, value the seen version as decimal text (`"1"`).
  `shouldAutoOpenGuide`: parse as an integer; not a finite positive integer → open; `< GUIDE_VERSION`
  → open; otherwise (equal or newer) → do not open. Read or write throwing → behave as unseen and
  ignore the write.
- **Rationale**: separate key keeps `parsePreferences` and its tests untouched (FR-017); a number
  is the minimum for versioning.
- **Alternatives**: a field in `santa-observer:prefs:v1` (couples the guide to the preference
  schema in `@santa/core`).

## R5 – Input type

- **Decision**: `matchMedia('(pointer: coarse)').matches` → `'touch'`, else `'mouse'`, with a
  `change` listener. Missing `matchMedia` → `'mouse'`.
- **Rationale**: "primary pointer decides" (user decision). `pointer` reflects the primary input.

## R6 – Phase source

- **Decision**: `snapshot.phase` from the store: `pre-departure` → before, `in-flight` / `at-stop`
  → live, `returned` → after, `null` (no snapshot yet) → unknown: the phase panel item and Watch
  preview are left out until the snapshot arrives (content follows live, FR-015).
- Preview: `mode === 'preview'` adds the Preview page; it also implies Watch preview is not
  offered (the button only renders in live mode).

## R7 – Auto-open trigger

- **Decision**: in `Main`, an effect on `webgl2Supported !== null` calls `openGuide('auto')` once
  if `shouldAutoOpenGuide()`. `Main` only mounts when the route and config are loaded, so loading
  and error screens never show it (FR-001).

## R8 – Phone layout

- **Decision**: the button has `aria-label="How to use"`; its text is "How to use" with a
  `?` short form shown under the phone media query (`max-width: 600px`, `max-height: 500px`), as a
  round pill. At 360 px the row holds My location, About and "?".

## R9 – Page focus and naming

- **Decision**: each page heading has an id and `tabIndex={-1}`; the dialog's
  `aria-labelledby` points at the current heading; on open and on every page change focus moves to
  the heading (FR-008).

## R10 – E2E isolation

- **Decision**: fixture option `guideSeen` (default `true`) adds an init script that writes
  `GUIDE_VERSION` only when the key is empty. `guide.spec.ts` sets `guideSeen: false`.
  `firstVisit` stays independent, so `first-visit.spec.ts` keeps testing view defaults.
