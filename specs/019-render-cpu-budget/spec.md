# Feature Specification: Render CPU Budget

**Feature Branch**: `019-render-cpu-budget`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Implement all three recommendations, if they are beneficial for application performance. Do all necessary perf testing to evaluate that. You will be implementing this all by yourself. Use speckit skills including analyze and converge. After implementation is done, create a PR, wait for CI to pass then merge and delete branch."

**Today (baseline)**: Santa Observer already draws the map, the 3D sleigh team and the snowfall on
the visitor's graphics card. The owner checked both browsers on a desktop with a dedicated
graphics card and a 144 Hz monitor: everything is hardware accelerated, yet the processor runs
about 10 °C warmer in Firefox than in Chrome while the app is open. The processor work comes from
what the app computes for every animation frame, not from drawing:

1. The animation runs at the display's refresh rate with no upper limit, so on a 144 Hz monitor
   every per-frame computation runs 144 times a second (2.4 times the work of a 60 Hz screen).
2. The flown path (and its glow) is handed to the map as a whole new line up to four times a
   second; the map then rebuilds its internal pieces for that whole line on background threads,
   and the line keeps growing during the journey.
3. Santa's marker is handed to the map as new data on every frame, which also makes the map
   rebuild that data on a background thread every frame.

**Decisions (2026-12-13, from the owner's interview)**:

- **Frame cap**: the journey animation runs at no more than **60 frames per second**, and at no
  more than **30** while the app's existing rendering-quality check has judged the device slow
  (or the visitor prefers reduced motion). The visitor's own camera gestures (drag, zoom, rotate)
  stay as smooth as the display allows.
- **Keep rule**: each of the three changes ships only if it cuts the measured processor time of the
  app (the page's main thread plus the map's background threads) by **at least 10 %** in a fixed
  journey scenario, with no visible regression. A change that misses the bar is dropped and its
  numbers are recorded in this feature's documents.
- **Measurement**: an automated, repeatable measurement in a headless browser records a
  performance trace of a fixed journey scenario and compares the processor time spent on the
  page's main thread and the map's background threads (drawing on the graphics side is excluded,
  as the headless browser emulates the graphics card in software). Several runs, median. The
  measurement is a script in the repository so the owner can re-run it on another machine.
- **Visual parity**: near-identical is enough. The path, its glow and Santa's marker must look the
  same at a glance in both views; sub-pixel differences at the path's leading edge are acceptable.

## Clarifications

### Session 2026-12-13

Resolved by the agent with the recommended option (the owner delegated all post-interview
decisions).

- Q: Against which build is each change judged, given that the frame cap also shrinks the other
  two changes' share of the work? → A: In order: the frame cap is judged against today's build on a
  simulated fast display; the path and marker changes are each judged on a normal 60 Hz display
  against the build with the changes already kept before them (cap, then path, then marker).
- Q: How is "a display faster than 60 Hz" simulated in a headless browser that cannot choose a
  refresh rate? → A: The page's animation frames are driven by a precise timer at the simulated
  rate (144 Hz, the owner's monitor), with the frame time as their timestamp, as a browser on such
  a display runs them. (Switching the browser's frame-rate limit off was tried first and rejected:
  it lets a light page spin over 1 000 frames per second, which no monitor does and which distorts
  the trace.)
- Q: Is the snowfall part of the measured scenarios? → A: Snow is off in every scenario except one
  frame-cap scenario with snow on, which checks the snowfall's own cap (FR-005).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The app keeps the computer cool on fast monitors (Priority: P1)

A visitor with a high-refresh monitor (120 Hz, 144 Hz or more) opens the app and watches the
journey, live or in a preview. The sleigh, the path and the map move as smoothly as on a 60 Hz
screen, but the app does no more animation work than a 60 Hz screen would need, so the computer
stays cooler and quieter, and a laptop's battery lasts longer.

**Why this priority**: It is the largest and cheapest saving. Every per-frame cost is multiplied by
the refresh rate, so capping the rate cuts all of them at once on exactly the machines where the
owner noticed the heat.

**Independent Test**: Run the measurement on a browser that refreshes faster than 60 Hz, with and
without the cap, and compare the processor time per second and the number of animation frames
per second.

**Acceptance Scenarios**:

1. **Given** a display refreshing faster than 60 Hz and a healthy device, **When** the journey
   animates, **Then** the app updates the journey at most 60 times per second.
2. **Given** the app has judged the device slow, or the visitor prefers reduced motion, **When**
   the journey animates, **Then** the app updates the journey at most 30 times per second.
3. **Given** a display at 60 Hz or slower, **When** the journey animates, **Then** the animation
   runs exactly as before (no frames are dropped by the cap).
4. **Given** the visitor drags, zooms or rotates the map, **When** the gesture runs, **Then** the
   map follows the gesture at the display's own rate, not limited by the cap.
5. **Given** the snowfall is on, **When** it animates, **Then** it also runs at most 60 times per
   second.

---

### User Story 2 - Updating the flown path costs less (Priority: P2)

While the journey runs, the flown path grows behind Santa. The visitor sees the same path, with
its lights or stardust and its glow, but the app no longer rebuilds the whole path from scratch on
every update, so the processor work for it no longer grows as the path gets longer.

**Why this priority**: The path is the largest piece of data that changes while the journey runs,
and its cost grows during the night. It is a bigger change than the cap, so it comes second.

**Independent Test**: Run the measurement late in the journey (long path) with and without the
change; check the path looks the same in both views.

**Acceptance Scenarios**:

1. **Given** the journey is far along (hundreds of cities visited), **When** Santa flies on,
   **Then** the drawn path, its decoration and its glow look the same as before at a glance,
   in 2D and in 3D.
2. **Given** a preview at high speed, **When** Santa crosses many cities, **Then** the path's
   leading end stays attached to Santa as before (it may lag by no more than it does today).
3. **Given** the visitor switches between 2D and 3D, or between the gift-bringers, or time jumps
   (preview restart, tab return), **When** the path is shown again, **Then** it is complete and
   correct for the shown moment.
4. **Given** the change does not reach the keep rule's 10 % saving, **Then** it is not shipped and
   its measured numbers are recorded.

---

### User Story 3 - Moving Santa's marker costs less (Priority: P3)

Santa's marker (the sleigh or Ježíšek icon in 2D, and on the globe when the 3D figure is not
shown) moves every frame. The visitor sees it move, turn and dim at night exactly as before, but
the app no longer makes the map rebuild the marker's data on every frame.

**Why this priority**: The saving depends on how costly that per-frame rebuild really is, which
only the measurement can tell. It is kept only if it pays off.

**Independent Test**: Run the measurement with and without the change; check the marker's
position, heading, picture and night dimming in both views.

**Acceptance Scenarios**:

1. **Given** the journey animates, **When** Santa moves, **Then** the marker is at the same place,
   points the same way and has the same picture and night dimming as before.
2. **Given** the 3D figure is shown, **When** the flat marker is hidden, **Then** it stays hidden,
   as before.
3. **Given** the visitor clicks or taps near the marker, **Then** the map behaves as before (the
   marker never catches clicks meant for cities).
4. **Given** the change does not reach the keep rule's 10 % saving, **Then** it is not shipped and
   its measured numbers are recorded.

---

### User Story 4 - The owner can measure the app's processor load (Priority: P2)

The owner (or a contributor) runs one command and gets the app's processor time per second for a
fixed journey scenario, as a median of several runs, together with the number of animation frames
per second, so changes like the three above can be judged by numbers instead of temperature.

**Why this priority**: The keep rule depends on it; it also makes future performance work
verifiable.

**Independent Test**: Run the command twice on the same build; the two medians agree within the
measurement's stated noise.

**Acceptance Scenarios**:

1. **Given** a running copy of the app, **When** the owner runs the measurement command, **Then**
   it prints, for each scenario, the median processor time per second for the page's main thread
   and for the map's background threads, and the frames per second.
2. **Given** the owner passes a different address, **When** the measurement runs, **Then** it
   measures that copy (for example the local stack, the Workers runtime or a deployment).

---

### Edge Cases

- The tab is hidden and shown again: the cap must not delay the first frame after the return, and
  the quality check's warm-up after a return still works.
- The browser delivers frames irregularly (for example 144 Hz with occasional jitter): the cap must
  not turn a steady 60 Hz display into an uneven 30 fps by dropping frames that arrive a fraction
  of a millisecond early.
- The quality check judges frame speed from the frames the app draws: a capped 60 fps on a fast
  monitor must still count as healthy, and a capped 30 fps in low quality must not make the check
  re-judge anything (its verdict is already one-way while the page is visible).
- The map's graphics context is lost and restored: the path and the marker come back correctly.
- The gift-bringer changes while the journey animates: the marker's picture and the path's
  decoration change at once, as before.
- Preview at the highest speed: Santa crosses cities several times per second, and the path and
  marker keep up as before.
- Time moves backwards (preview restart): the path shrinks back correctly.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The journey animation (Santa, the path, the gifts, the follow camera, the day and
  night updates and the 3D figure) MUST update at most 60 times per second while the rendering
  quality is high.
- **FR-002**: The journey animation MUST update at most 30 times per second while the rendering
  quality is low (device judged slow, or the visitor prefers reduced motion).
- **FR-003**: On a display refreshing at 60 Hz or slower, the animation MUST update on every frame
  the display offers while the quality is high (the cap must tolerate normal frame-time jitter).
- **FR-004**: The visitor's camera gestures MUST NOT be limited by the cap.
- **FR-005**: The snowfall MUST update at most 60 times per second.
- **FR-006**: After the page becomes visible again, the first journey update MUST happen at once,
  not wait for the cap.
- **FR-007**: The flown path, its decoration and its glow MUST look the same at a glance as
  before in both views, at every moment of the journey, after view and gift-bringer switches,
  time jumps and a graphics-context restore.
- **FR-008**: Updating the flown path MUST NOT require the map to rebuild the already-flown,
  unchanged part of the path on each update, if this change meets the keep rule (FR-011).
- **FR-009**: Santa's flat marker MUST keep its position, heading, picture, night dimming,
  visibility rules and click behaviour.
- **FR-010**: Moving Santa's flat marker MUST NOT require the map to rebuild map data on every
  frame, if this change meets the keep rule (FR-011).
- **FR-011**: Each of the three changes (frame cap, path updates, marker updates) MUST be kept only
  if the measurement shows at least a 10 % reduction of the app's processor time per second
  (main thread plus map background threads, median of at least 5 runs) in its target scenario,
  compared with the build without that change (the frame cap on a simulated fast display against
  today's build; the path and marker changes on a 60 Hz display against the build with the changes
  kept before them), and no visible regression. Changes that miss it
  MUST be removed, with their numbers recorded in the feature's documents.
- **FR-012**: The repository MUST contain a measurement command that opens a given copy of the app
  in a headless browser, plays fixed journey scenarios (2D and 3D, early and late in the journey),
  records performance traces and prints the median processor time per second of the page's main
  thread and of the map's background threads, and the frames per second.
- **FR-013**: The measurement MUST be able to simulate a display faster than 60 Hz (animation
  frames driven at a chosen rate, 144 Hz for the owner's monitor) and record the update rate
  reached, so the frame cap's effect can be measured. Snow is off in every scenario except one frame-cap scenario with snow on.
- **FR-014**: The measured before-and-after numbers of every change MUST be recorded in the
  feature's documents.
- **FR-015**: All existing behaviour checked by the current automated tests MUST keep working
  (journey, views, follow camera, gifts, refreshments, day and night, gift-bringers, context
  restore, tab return, quality fallback).

### Key Entities

- **Scenario**: a fixed, repeatable way of watching the journey for the measurement: view (2D or
  3D), journey moment (early or late), duration and simulated display rate.
- **Measurement result**: for one scenario and one build, the median processor time per second of
  the main thread and of the map's background threads, the frames per second, and the run count.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a simulated display faster than 60 Hz, the app's processor time per second while
  the journey animates drops by at least 10 % with the frame cap (target: roughly in proportion to
  the frames saved).
- **SC-002**: With the frame cap on a fast display, the journey updates 55 to 60 times per second
  in high quality and 27 to 30 in low quality; on a 60 Hz display it still updates about 60 times
  per second.
- **SC-003**: Every shipped path or marker change cuts processor time per second by at least 10 %
  in its target scenario; changes that do not are absent from the final build, with their numbers
  recorded.
- **SC-004**: All existing automated checks pass, and the path, glow and marker look the same at a
  glance in side-by-side screenshots of both views before and after.
- **SC-005**: Two runs of the measurement on the same build agree within the noise the
  measurement reports, so a 10 % change is distinguishable from noise.

## Assumptions

- The measurement runs headless Chromium on the development machine (WSL2, software graphics).
  Graphics-side work is excluded from the comparison because there it runs on the processor
  in software; on a visitor's machine it runs on the graphics card. Firefox is not measured
  automatically: the changes reduce work that both browsers do, so a saving in Chromium is taken
  as a saving in Firefox.
- The 10 % bar is measured on the whole app's processor time (main thread plus map background
  threads) in the scenario the change targets, not on the changed code alone.
- The 60 and 30 fps caps follow the constitution's target of 60 fps on a recent laptop and at least
  30 fps on a mid-range phone; the existing low-quality fallback keeps its current trigger.
- The lights-on-the-path animation already ticks on its own timer at a low rate and is not changed.
- The 3D sleigh team already draws within the map's own frame; it follows the capped journey
  updates and needs no separate change.
- No new runtime dependency is added; the measurement uses the testing tools already in the
  repository.
