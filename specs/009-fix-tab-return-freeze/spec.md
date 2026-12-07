# Feature Specification: Animations Keep Running After Returning to the Tab

**Feature Branch**: `009-fix-tab-return-freeze`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Fix: When user switches the out from the tab to another tab and then returns back, the animations are not working anymore - they are frozen. User has to reload the page. Implement a fix. Do it all by yourself, use speckit skills, including analyze and converge. After implementation is done, create a PR wait for Ci to PASS, then merge and delete branch"

**Today (baseline)**: The app lowers its rendering quality when the device seems too slow to draw
smoothly. Lower quality holds the 3D sleigh team in a still pose (no gallop, no bobbing, no
nose-glow pulse), turns off the globe's glow and draws a coarser path. Only the visitor's
reduced-motion preference is ever undone; a "too slow" verdict lasts until the page is reloaded.
The very first seconds after the page loads are not judged, because loading the map is
always slow. The seconds right after the visitor returns to the tab are judged, although the map
then does the same catching-up work (Santa has moved, the camera jumps to him, new map imagery
loads). A busy return therefore reads as a slow device, and the animations freeze for the rest
of the visit. Time spent while the tab is hidden is already excluded.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Animations resume after a tab switch (Priority: P1)

A visitor watches Santa on the 3D globe with the reindeer galloping. They switch to another
browser tab (or app) for a while, then come back. The map jumps to Santa's current position and
the reindeer gallop, the sleigh bobs and Rudolph's nose pulses again, just as before they left,
without reloading the page.

**Why this priority**: This is the reported defect. Frozen animations make the app look broken
and the only remedy today is a reload.

**Independent Test**: Open the globe, wait until the app is past its start-up period, hide the
tab, return, keep the app busy for a few seconds (as a heavy catch-up would), and check that the
rendering quality is still the full one and the 3D team is still animated.

**Acceptance Scenarios**:

1. **Given** the visitor watches the 3D globe in full quality, **When** they leave the tab and
   come back, **Then** the 3D team keeps animating and the globe keeps its glow.
2. **Given** the visitor has come back to the tab, **When** the first seconds after the return are
   slow because the map catches up, **Then** those seconds are not used to lower the quality.
3. **Given** the visitor leaves and returns to the tab many times, **When** each return is busy,
   **Then** the quality is still the full one after every return.

---

### User Story 2 - A return gives the device a fresh chance (Priority: P2)

A visitor's page dropped to low quality earlier in the visit (for example because frames were
throttled while the window was in the background, or because of a one-off burst of work). When
they come back to the tab, the app judges the device again from scratch, exactly as it does
after a page load, instead of keeping the old verdict until a reload.

**Why this priority**: It removes the need to reload in every case where the low verdict was
caused by circumstances that are gone, not only the busy-return case of Story 1.

**Independent Test**: Force the page into low quality through slow frames, hide the tab, return,
and check that the quality is the full one again right after the return.

**Acceptance Scenarios**:

1. **Given** the page dropped to low quality because frames were slow, **When** the visitor
   leaves the tab and comes back, **Then** the full quality is restored at once and the 3D team
   animates again.
2. **Given** the device really is too slow, **When** the visitor has come back and frames stay
   slow for longer than the start-up period plus one measuring period, **Then** the quality drops
   to low again, as it would after a page load.
3. **Given** the visitor prefers reduced motion, **When** they leave the tab and come back,
   **Then** the quality stays low (the preference wins, as today).

---

### Edge Cases

- The visitor returns before the start-up period after page load is over: the start-up period
  simply begins again; nothing is judged early.
- The visitor returns after only a moment (under a second): handled the same as a long absence.
- The page is restored from the browser's back/forward cache: it becomes visible again and is
  treated as a return.
- The tab is hidden again during the start-up period after a return: the next return starts it
  again.
- The 2D map in low quality draws a coarser path; after a return it is drawn in full detail again
  (Story 2) until the device is judged slow again.
- Frames that are slow while the page stays visible and in front are judged exactly as today
  (no change for a device that is really slow while watched).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: After the page becomes visible again following a period hidden, the app MUST NOT
  use the frames of the following start-up period (the same length as the one after page load)
  to decide that the device is too slow.
- **FR-002**: When the page becomes visible again, any earlier "too slow" verdict MUST be
  withdrawn, so the full quality (with all animations) applies again at once.
- **FR-003**: After a return, the device MUST be judged by the same rules as after a page load: if
  frames stay slow beyond the start-up period and one full measuring period, the quality MUST
  drop to low again.
- **FR-004**: The visitor's reduced-motion preference MUST keep the quality low across hiding and
  returning, as today.
- **FR-005**: While the page stays visible, the rule that a "too slow" verdict is never undone
  MUST remain, so the quality does not flap back and forth during viewing.
- **FR-006**: The behaviour MUST be the same in the 2D and 3D views (one quality decision serves
  both).
- **FR-007**: The rendering quality and whether the 3D team is animated MUST stay observable on the
  page for automated tests, as today.

### Key Entities

- **Rendering quality verdict**: full or low. Low while the visitor prefers reduced motion, or
  after frames were slow for a whole judged measuring period. A slow-frame verdict is withdrawn on
  every return to the page; the reduced-motion preference is kept.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of test runs that leave the tab and return with a busy catch-up of up to
  5 seconds, the 3D team is still animated afterwards, with no reload.
- **SC-002**: In 100% of test runs where the page had dropped to low quality from slow frames, the
  full quality is back within one frame of returning to the tab.
- **SC-003**: A device whose frames stay slow is back in low quality within 11 seconds of
  returning (start-up period plus one measuring period, plus one frame of slack).
- **SC-004**: Visitors never need to reload the page to get animations back after a tab switch.

## Assumptions

- The reported freeze is the low-quality still pose of the 3D team, set by the slow-frame verdict
  (the only mechanism that stops all of the team's motion while the map keeps working). Santa's
  movement itself is driven by the clock and already catches up on return.
- The start-up period (5 seconds) and the measuring period (5 seconds) keep their current
  lengths; only when they apply changes.
- Withdrawing the verdict on return costs a really slow device about 10 seconds of full-quality
  drawing per return; this is accepted in exchange for never needing a reload.
- Losing the graphics context in the background (the browser discarding the map's drawing
  resources) is a separate failure with a separate symptom (the 3D team is replaced by the flat
  picture) and is out of scope here.
