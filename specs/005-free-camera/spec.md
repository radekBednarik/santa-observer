# Feature Specification: Free Camera on the Globe

**Feature Branch**: `005-free-camera`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "As a user, I want to be able to move the camera freely on the globe, especially when following the santa. now the camera angle is locked."

**Today (baseline)**: On the 3D globe the visitor cannot rotate or tilt the view by hand; north
is always up. "Follow Santa" keeps Santa centred at a fixed 50° tilt, and any pan, zoom or
rotation by the visitor turns following off (specs/001 FR-012, specs/003 Assumptions).

**Decisions (2026-12-06, from the user)**:

- While following Santa on the globe, a one-finger or left-mouse drag **orbits** the camera
  around Santa (turns and tilts the view) instead of panning away. Santa stays centred and
  following stays on.
- Hand rotation and tilt are available on the **3D globe only**. The 2D map stays flat and
  north-up, and its follow behaviour is unchanged (Constitution II: see FR-014 for why 2D is out
  of scope).
- Following keeps the angle and zoom the visitor chose. The default follow tilt is applied only
  when following starts. A compass control returns the globe to north-up and the default tilt.
- A **"Behind Santa"** toggle (chase view) turns the camera with Santa's direction of travel. It
  sits next to the Follow Santa button and is shown on the globe only; turning it on also turns
  following on.
- On the globe, only the Follow Santa button turns following off (besides the existing app-level
  actions that already change the view, such as switching to 2D). Gestures never do.
- Rotating by hand while "Behind Santa" is on turns "Behind Santa" off (following stays on), so
  the compass direction the visitor chose sticks. Tilting and zooming keep it on.

## Clarifications

### Session 2026-12-06

- Q: While following on the globe, may the visitor zoom out to see the whole Earth? → A: Yes.
  Zooming keeps following on at any zoom the globe allows; the close-up zoom (specs/003) is
  applied only at the moment following starts (auto-resolved (user away), recommended option).
- Q: What do the arrow keys do while following on the globe? → A: They orbit like a drag:
  left/right turn the view around Santa, up/down change the tilt; following stays on
  (auto-resolved (user away), recommended option: keyboard parity with the drag gesture).
- Q: Is the "Behind Santa" choice remembered? → A: Yes, on the visitor's device together with the
  view, follow and basemap choices; it starts off for first-time visitors (auto-resolved (user
  away), recommended option).
- Q: While "Behind Santa" is on, does a tilt drag that drifts slightly sideways switch it off? →
  A: No; while chasing, sideways movement is ignored until it adds up to a deliberate turn of a
  few degrees, which then ends "Behind Santa" (auto-resolved (user away), recommended option).
- Q: Is the compass shown all the time on the globe, or only when the view is turned or tilted?
  → A: Always on the globe, so the layout stays stable (auto-resolved (user away), recommended
  option).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visitor looks around Santa while following him (Priority: P1)

A visitor follows Santa on the 3D globe and wants to see the sleigh team from a different side
and angle. They drag on the globe (or swipe with one finger on a phone): the camera swings around
Santa and tilts up or down, while Santa stays in the centre of the screen and keeps moving along
his route. They zoom in for a close look or out to see where he is on the Earth; following never
switches off by itself. The angle they chose stays as Santa flies on.

**Why this priority**: This is the request: the camera angle is locked today, especially while
following.

**Independent Test**: On the globe with Follow Santa on, drag horizontally and vertically, zoom in
and out, and confirm the view turns and tilts around Santa, Santa stays centred, the Follow Santa
button stays on, and the chosen angle is kept over the next seconds.

**Acceptance Scenarios**:

1. **Given** the globe with Follow Santa on, **When** the visitor drags left or right, **Then**
   the compass direction of the view changes, Santa stays centred, and Follow Santa stays on.
2. **Given** the globe with Follow Santa on, **When** the visitor drags up or down, **Then** the
   tilt changes within the allowed range, Santa stays centred, and Follow Santa stays on.
3. **Given** the visitor has turned and tilted the view while following, **When** Santa keeps
   moving, **Then** the camera keeps that compass direction and tilt (it does not snap back).
4. **Given** the globe with Follow Santa on, **When** the visitor zooms in or out (wheel, pinch,
   keyboard or zoom buttons), **Then** the zoom changes, Santa stays centred, and Follow Santa
   stays on.
5. **Given** the globe with Follow Santa on, **When** the visitor uses the arrow keys on the map,
   **Then** left/right turn the view around Santa, up/down change the tilt, and Follow Santa
   stays on.
6. **Given** the globe with Follow Santa on and a changed angle, **When** the visitor turns Follow
   Santa off and on again, **Then** following starts again with the default tilt and keeps the
   current compass direction (specs/003).

---

### User Story 2 - Visitor turns and tilts the globe freely when not following (Priority: P2)

A visitor explores the globe without following Santa. Besides panning and zooming as today, they
can turn the globe (right-drag or Ctrl-drag with a mouse, two-finger twist on a touch screen) and
tilt it (right-drag or Ctrl-drag up/down, two-finger drag up/down on touch, Shift with the arrow
keys). A compass shows which way north is; activating it brings the globe back to north-up and
flat.

**Why this priority**: Free camera outside following completes the request, but following is the
main use.

**Independent Test**: On the globe with Follow Santa off, rotate and tilt with mouse, touch and
keyboard, confirm the view changes and the compass reflects the direction, then activate the
compass and confirm north is up and the globe is flat again.

**Acceptance Scenarios**:

1. **Given** the globe with Follow Santa off, **When** the visitor right-drags (or Ctrl-drags)
   sideways, **Then** the view turns and the compass shows the new direction.
2. **Given** the globe with Follow Santa off, **When** the visitor right-drags (or Ctrl-drags) up
   or down, **Then** the tilt changes within the allowed range.
3. **Given** a touch screen on the globe with Follow Santa off, **When** the visitor twists two
   fingers, **Then** the view turns; **When** they drag two fingers up or down, **Then** the tilt
   changes.
4. **Given** the globe turned and tilted, **When** the visitor activates the compass, **Then** the
   view returns to north-up and flat (or to north-up and the default follow tilt if following is
   on).
5. **Given** the globe with Follow Santa off, **When** the visitor drags with one finger or the
   left mouse button, **Then** the globe pans as today.

---

### User Story 3 - Visitor rides behind Santa (Priority: P3)

A visitor wants a "chase" view, as if flying just behind the sleigh. On the globe they switch on
"Behind Santa" next to the Follow Santa button. Following starts if it was off, and the view turns
smoothly so Santa's direction of travel points up the screen, keeping it that way as he changes
course between stops. They can still tilt and zoom. If they turn the view by hand, "Behind Santa"
switches off and the direction they chose stays, while following continues.

**Why this priority**: Explicitly requested as an option, but builds on the free camera.

**Independent Test**: On the globe, switch on "Behind Santa", confirm following turns on and the
view direction matches Santa's direction of travel across at least one change of course; tilt
and zoom and confirm it stays on; turn by hand and confirm it switches off while following
stays on.

**Acceptance Scenarios**:

1. **Given** the globe with Follow Santa off, **When** the visitor switches on "Behind Santa",
   **Then** Follow Santa turns on and the view turns smoothly until Santa's direction of travel
   points up the screen.
2. **Given** "Behind Santa" is on, **When** Santa changes course at a stop, **Then** the view
   turns smoothly to the new direction (no instant jump).
3. **Given** "Behind Santa" is on, **When** the visitor tilts or zooms, **Then** "Behind Santa"
   and following stay on.
4. **Given** "Behind Santa" is on, **When** the visitor turns the view by hand (drag sideways,
   twist, arrow keys or the compass), **Then** "Behind Santa" switches off, following stays on,
   and the view keeps the direction the visitor chose.
5. **Given** "Behind Santa" is on, **When** the visitor turns Follow Santa off, **Then** "Behind
   Santa" switches off too.
6. **Given** Santa is at the North Pole (before departure or after return), **When** "Behind
   Santa" is on, **Then** the view keeps its last direction instead of spinning.
7. **Given** the 2D map, **Then** the "Behind Santa" toggle is not shown.

---

### Edge Cases

- **Switching to 2D**: the map becomes flat and north-up as today; following continues as today.
  "Behind Santa" stays remembered but has no effect in 2D and its toggle is hidden; returning to
  the globe with it still on and following on resumes the chase view.
- **Returning to the globe**: the globe starts flat and north-up (specs/003 FR-007); following, if
  on, applies the default tilt again.
- **Globe unavailable** (falls back to 2D): no rotate or tilt controls, no compass, no "Behind
  Santa" toggle.
- **Low quality / reduced motion**: the chase view still turns with Santa (the visitor asked for
  it), but each turn is gentle and never faster than a comfortable rate; nothing else changes.
- **Drag that starts on Santa's model or a stop marker while following**: still orbits; tapping
  (no drag) a stop behaves as today.
- **Tilt at the limits**: tilting further than the allowed range stops at the limit; the camera
  never goes below the surface.
- **Very fast course change** (polar legs, date line): the chase view turns the short way round,
  never a full spin.
- **Gesture during a smooth chase turn**: the visitor's gesture wins immediately; a turn by hand
  ends "Behind Santa" as in Story 3.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: On the 3D globe, visitors MUST be able to turn the view (change its compass
  direction) and tilt it by hand with mouse, touch and keyboard.
- **FR-002**: Tilt MUST stay between flat (looking straight down) and a ceiling of at least 60°,
  chosen during planning so the sky and Santa remain visible.
- **FR-003**: While Follow Santa is on in 3D, a one-finger or left-mouse drag MUST orbit the
  camera around Santa: horizontal movement changes the compass direction, vertical movement
  changes the tilt. Santa MUST stay centred during and after the drag.
- **FR-004**: While Follow Santa is on in 3D, turning, tilting, orbiting and zooming by any input
  MUST NOT turn following off. Only the Follow Santa button turns it off (or the existing
  app-level actions that already change it).
- **FR-005**: While Follow Santa is on in 3D, the arrow keys MUST orbit around Santa (left/right
  turn, up/down tilt).
- **FR-006**: While following in 3D, the camera MUST keep the compass direction, tilt and zoom the
  visitor last chose. The default follow tilt and close-up zoom (specs/003) MUST be applied only
  when following starts (button, "Behind Santa", or entering 3D with following on).
- **FR-007**: When Follow Santa is off in 3D, one-finger / left-mouse drag MUST pan as today, and
  rotation and tilt MUST be available through right-drag, Ctrl-drag, two-finger twist and
  two-finger vertical drag, and Shift with the arrow keys.
- **FR-008**: The globe MUST always show a compass control that indicates the current compass direction.
  Activating it MUST return the view to north-up and to the default tilt for the current state
  (flat when not following, the follow tilt when following). It MUST be operable by keyboard and
  have an accessible name.
- **FR-009**: The globe MUST offer a "Behind Santa" toggle next to the Follow Santa button, shown
  only while the 3D globe is active. Turning it on MUST also turn following on.
- **FR-010**: While "Behind Santa" is on, the view's compass direction MUST follow Santa's
  direction of travel smoothly, turning the short way round, at a limited rate (no instant
  jumps). While Santa is at the North Pole the view MUST keep its last direction.
- **FR-011**: Turning the view by hand while "Behind Santa" is on (any input, including the
  compass) MUST switch "Behind Santa" off and keep following on. While chasing, sideways input
  below a small threshold (a few degrees of turn, set in planning) MUST be ignored so a tilt drag
  does not end it. Tilting and zooming MUST NOT switch it off. Turning following off MUST switch "Behind Santa" off.
- **FR-012**: The "Behind Santa" choice MUST be remembered on the visitor's device with the other
  view preferences, start off for first-time visitors, and be exposed to assistive technology as
  a toggle with its on/off state.
- **FR-013**: Switching from 3D to 2D MUST make the map flat and north-up; switching back to 3D
  MUST start north-up and flat, with following (if on) applying its default tilt again.
- **FR-014**: The 2D map MUST keep today's behaviour: no rotation or tilt, and any pan, zoom or
  rotation by the visitor turns following off. Reason for excluding 2D (Constitution II): the
  journey shown is the same in both views; this feature changes only how the globe's camera is
  steered, and a turned or tilted flat map adds little while costing orientation. (Since
  specs/026 a zoom in 2D keeps following on.)
- **FR-015**: Free camera MUST NOT change what is shown about the journey (Santa's position,
  route, stops, info panel) and MUST keep the app responsive (Constitution VI frame targets).

### Key Entities

- **Camera view (3D)**: compass direction, tilt and zoom of the globe; owned by the visitor once
  set, kept while following.
- **View preferences**: existing remembered choices (view, follow, basemap) plus the new
  "Behind Santa" choice.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In 100% of attempts, orbiting, tilting or zooming while following on the globe
  leaves Follow Santa on and Santa within a few pixels of the screen centre once the gesture ends.
- **SC-002**: After the visitor changes the angle while following, the compass direction and tilt
  stay within 1° of the chosen values for at least 30 seconds of Santa's travel (without "Behind
  Santa").
- **SC-003**: With "Behind Santa" on, within 2 seconds of a course change the view direction is
  within 5° of Santa's direction of travel, and it never turns faster than a comfortable limit
  set in planning.
- **SC-004**: A visitor can reach any compass direction and any tilt in the allowed range with
  each of mouse, touch and keyboard alone.
- **SC-005**: Activating the compass returns to north-up (within 1°) and the default tilt in 100%
  of attempts.
- **SC-006**: The 2D map behaves exactly as before (all existing 2D follow and view tests keep
  passing).
- **SC-007**: Frame-rate targets of the 3D view are still met while orbiting and in the chase
  view.

## Assumptions

- Gesture conventions follow common web globes (Google Earth, MapLibre defaults): right-drag or
  Ctrl-drag to rotate and tilt, two-finger twist and two-finger vertical drag on touch, Shift
  with the arrow keys.
- "Direction of travel" is Santa's heading already computed by the shared journey core; no new
  journey logic is needed.
- While following, zoom changes are centred on Santa (not on the pointer), so Santa stays centred.
- Existing actions that already set or clear following (the Follow Santa button, restored
  preferences) keep working; no new way to stop following by gesture is added on the globe.
- The default follow tilt (about 50°) and close-up zoom from specs/003 are kept as defaults.
- No new service, dependency or setting beyond the "Behind Santa" toggle and the compass control.
