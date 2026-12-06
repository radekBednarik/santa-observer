# Feature Specification: 3D Santa, Sleigh and Reindeer on the Globe

**Feature Branch**: `003-santa-3d-sleigh`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "As a user, I want to be able to see the Santa on his sleigh and reindeers (with Rudolph with red glowing nose in the front ;)) as a 3D model when observing Santa travelling - on the globe map. On the 2D map, current schematic picture is fine."

**Decisions (2026-12-06, from the user)**:

- The model is made from free, public-domain-equivalent (CC0) 3D assets. Separate CC0 pieces
  (sleigh, reindeer, Santa) may be combined, recoloured and simplified; Rudolph's glowing red
  nose may be added to a CC0 reindeer. Only a piece with no usable CC0 source may be built by the
  project itself.
- The team is the classic one: eight reindeer in four pairs, with Rudolph leading alone in front.
- The model is small when the whole globe is in view and grows as the visitor zooms towards
  Santa.
- While following Santa in the 3D view, the camera tilts so the visitor sees the team from the
  side and above, not only from directly overhead. Free exploration keeps today's camera.
- The model is animated (running reindeer, gently bobbing sleigh, pulsing nose glow). In the
  low-quality mode (reduced motion or a slow device) the model stays but holds still; the nose
  still glows, without pulsing.
- The model download is at most 1 MB and is fetched only when the 3D view is used.
- The 2D map keeps today's flat sleigh picture (Constitution II: the 2D view is explicitly out of
  scope for this change, at the user's request).

## Clarifications

### Session 2026-12-06

- Q: How large may the model grow when the visitor zooms in towards Santa? → A: From about
  1.5× the flat sleigh picture at the widest zoom up to a cap of one fifth of the shorter screen
  side (auto-resolved (user away), recommended option).
- Q: While following Santa in 3D, does the camera turn to chase him from behind, or keep north
  up? → A: Keep the current compass direction (north up unless the visitor rotated it); only the
  tilt changes, so the team is mostly seen from the side (auto-resolved (user away), recommended
  option: less motion, familiar globe orientation).
- Q: Can the visitor click or tap the 3D model, and does it need its own screen-reader text? →
  A: No; it is decorative like today's sleigh picture, does not catch clicks meant for stops, and
  the info panel stays the accessible source of Santa's state (auto-resolved (user away),
  recommended option).

- Implementation finding (2026-12-06, T012 visual check): a 50° tilt over the whole globe puts
  Santa on the horizon. Decision (autonomous, user away): Follow Santa in 3D also zooms in to at
  least zoom level 4 (close-up); a closer zoom is kept. 2D following is unchanged (FR-007).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visitor sees Santa's 3D sleigh team on the globe (Priority: P1)

A visitor switches to the 3D globe view. In place of the flat sleigh picture they see a small 3D
model at Santa's position: Santa sitting in his sleigh, pulled by eight reindeer in four pairs,
with Rudolph alone in front and his nose glowing red. The team points the way Santa is flying and
floats just above the surface. As the visitor zooms in towards Santa the model grows, and as they spin the globe the team
stays anchored to Santa's position.

**Why this priority**: This is the feature. Everything else polishes how it is presented.

**Independent Test**: Open the app with an injected time during the journey, switch to the 3D
view, and check that the 3D team is drawn at Santa's position, faces his heading, and that the
flat sleigh picture is not shown on the globe.

**Acceptance Scenarios**:

1. **Given** the journey is in progress and the visitor is in the 3D view, **When** the globe is
   shown, **Then** a 3D model of Santa in his sleigh with eight reindeer in four pairs and Rudolph
   in front is drawn at Santa's current position, and the flat sleigh picture is not drawn.
2. **Given** the model is shown, **When** Santa's heading changes between stops, **Then** the
   team turns so that Rudolph always leads in the direction of travel.
3. **Given** the model is shown, **When** the visitor looks closely at the team, **Then** Rudolph
   is clearly identifiable by a red nose that glows (brighter than its surroundings, visible
   against the night globe).
4. **Given** the model is shown with the whole globe in view, **When** the visitor zooms in
   towards Santa, **Then** the model becomes larger on screen, and at the widest zoom it is still
   visible (no smaller than today's flat sleigh picture).
5. **Given** the visitor switches from 3D back to 2D, **When** the map is shown, **Then** the flat
   sleigh picture is shown exactly as today and no 3D model is drawn.
6. **Given** Santa is before the start (at the North Pole) or after the finish, **When** the
   visitor opens the 3D view, **Then** the model is shown at Santa's position (the pole included)
   without visual glitches.

---

### User Story 2 - Following Santa shows the team in perspective (Priority: P2)

While "Follow Santa" is on in the 3D view, the camera tilts and keeps Santa centred so the
visitor sees the sleigh team in perspective as it crosses the globe. When the visitor takes over
the camera (drag or zoom), following stops as it does today and the camera stays
where the visitor put it.

**Why this priority**: Viewed from straight above, a 3D team looks almost flat; the tilt is what
makes the model worth having. It depends on Story 1.

**Independent Test**: In the 3D view with an injected time, turn on Follow Santa and check that
the camera is tilted and centred on Santa; drag the map and check that following stops and the
camera tilt stays as it was.

**Acceptance Scenarios**:

1. **Given** the visitor is in the 3D view, **When** Follow Santa is on, **Then** the camera is
   tilted (not looking straight down) and keeps Santa in view as he moves.
2. **Given** Follow Santa is on in the 3D view, **When** the visitor drags or zooms the map,
   **Then** following stops as it does today, the tilt stays as it was, and the camera does not
   jump back.
3. **Given** Follow Santa is on in the 3D view, **When** the visitor switches to 2D, **Then** the
   2D map is shown without tilt, as today, and following continues in 2D.
4. **Given** Follow Santa is off, **When** the visitor explores the 3D globe, **Then** the camera
   behaves as it does today (no automatic tilt).

---

### User Story 3 - The team comes alive, and still works on modest devices (Priority: P3)

In normal quality the reindeer run, the sleigh bobs gently, and Rudolph's nose pulses. When the
app runs in low quality (the visitor prefers reduced motion, or the device has been too slow),
the model holds still, Rudolph's nose still glows without pulsing, and the rest of the app works
as before. If the model cannot be shown at all (it fails to load, or the device cannot draw it),
the globe shows today's flat sleigh picture instead, so Santa is never missing.

**Why this priority**: Animation adds charm, but the visible, correctly placed model (Story 1)
already delivers the feature. Graceful fallbacks protect existing behaviour.

**Independent Test**: With an injected time, compare two frames a moment apart in normal quality
(the reindeer pose differs) and in reduced-motion mode (the pose is identical); block the model
download and check that the flat sleigh picture appears on the globe.

**Acceptance Scenarios**:

1. **Given** normal quality, **When** the model is shown, **Then** the reindeer legs move, the
   sleigh bobs and the nose glow pulses, continuously and smoothly.
2. **Given** the visitor prefers reduced motion, or the app has switched to low quality, **When**
   the model is shown, **Then** it holds still (no running, bobbing or pulsing) and Rudolph's nose
   still glows red.
3. **Given** the model download fails or the model cannot be drawn, **When** the visitor is in the
   3D view, **Then** today's flat sleigh picture is shown at Santa's position and the rest of the
   app works normally; no blocking error is shown.
4. **Given** the model is still downloading, **When** the visitor opens the 3D view, **Then**
   today's flat sleigh picture is shown until the model is ready, then the model replaces it.
5. **Given** the visitor never opens the 3D view, **When** they use the app, **Then** the model is
   not downloaded.

---

### Edge Cases

- Santa at or near a pole: the model is drawn at the true position on the globe and still points
  along his heading without flipping or spinning.
- Santa crossing the date line (180° longitude): the model moves smoothly across, no jump.
- Santa stopped at a stop (delivering): the model stays at the stop, facing the last heading;
  animation continues in normal quality.
- Santa on the far side of the globe from the camera: the model is hidden by the globe like other
  journey markers, not drawn through the Earth.
- Visitor rapidly switches 2D/3D several times: exactly one sleigh representation is visible at
  any time (flat picture in 2D, 3D model or fallback picture in 3D).
- The quality mode switches from high to low while the model is shown: the animation stops on the
  next frame without the model disappearing.
- The model is overlapping the travelled path, stops or the "My location" marker: the model draws
  over the path and stop dots near Santa; selection of stops still works as today.
- The device or browser loses its drawing context and restores it: the model or the fallback
  picture comes back with the map.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: In the 3D globe view, the system MUST show Santa as a 3D model of Santa sitting in
  his sleigh, pulled by eight reindeer in four pairs, led by Rudolph alone in front.
- **FR-002**: Rudolph MUST have a red nose that glows: it MUST stay bright red regardless of the
  globe's lighting and MUST stand out against the night globe.
- **FR-003**: The model MUST be placed at Santa's position from the shared journey state, floating
  just above the surface, and MUST be oriented so Rudolph leads along Santa's current heading.
  View code MUST NOT compute Santa's position or heading itself (Constitution II).
- **FR-004**: At the widest globe zoom the model MUST appear at least as large on screen as today's
  flat sleigh picture (about 1.5× its size), and it MUST grow as the visitor zooms in towards
  Santa, up to a cap of one fifth of the shorter screen side.
- **FR-005**: In the 2D view the system MUST keep today's flat sleigh picture unchanged and MUST
  NOT show the 3D model.
- **FR-006**: In the 3D view, while the model is shown, the flat sleigh picture MUST NOT be drawn
  as well (exactly one Santa representation is visible).
- **FR-007**: When Follow Santa is on in the 3D view, the camera MUST be tilted so the team is
  seen in perspective, MUST zoom in to at least a close-up level if the globe is zoomed further
  out (tilted over the whole globe, Santa sits on the horizon and the team is seen edge-on), and
  MUST keep Santa in view as he moves, keeping the current compass
  direction (no automatic rotation); in 2D and with following off the camera MUST behave as
  today. Turning Follow Santa on again in 3D MUST restore the follow tilt.
- **FR-008**: Any visitor camera gesture MUST stop following exactly as today; the camera MUST NOT
  snap back to the follow tilt afterwards.
- **FR-009**: In normal quality the model MUST be animated: reindeer running, sleigh bobbing,
  nose glow pulsing. The animation MUST be driven by the frame clock for display only and MUST
  NOT influence Santa's simulated position or any journey data (Constitution I).
- **FR-010**: In the low-quality mode the model MUST hold still, with Rudolph's nose glowing
  steadily; switching between qualities MUST take effect without reloading the model.
- **FR-011**: The model MUST be loaded only when the 3D view is first used. Until it is ready, and
  for good if loading fails or the device cannot draw it, the globe MUST show today's flat sleigh
  picture instead.
- **FR-012**: A failure to load or draw the model MUST NOT show a blocking error and MUST NOT
  affect the rest of the app; it MAY be recorded for diagnostics.
- **FR-013**: The model file(s) MUST total at most 1 MB as downloaded, and MUST be served by the
  app itself from under its own address prefix (no third-party host at runtime).
- **FR-014**: The model MUST be built only from assets licensed CC0 (or equivalent public-domain
  dedication), optionally combined, recoloured or simplified, plus project-made pieces where no
  CC0 source exists. The source and licence of every asset MUST be recorded in the repository and
  shown in the app's About information.
- **FR-015**: The model MUST be hidden by the globe when Santa is on the far side of the Earth, and
  MUST NOT be drawn through the Earth.
- **FR-016**: The model MUST show correctly at and near both poles and across the date line,
  without flipping, spinning or jumping.
- **FR-017**: The model MUST be decorative: it MUST NOT capture clicks or taps meant for stops
  or the map, and the info panel remains the accessible description of Santa's state.

### Key Entities

- **Sleigh team model**: The 3D representation of Santa, sleigh, eight reindeer and Rudolph.
  Attributes: parts (Santa, sleigh, reindeer ×8, Rudolph with nose), animation clips (run, bob,
  nose pulse), download size, asset sources and licences.
- **Model placement**: Derived per frame from the shared journey state: position (lat/lon),
  heading, altitude above the surface, on-screen size from the current zoom.
- **Model presentation state**: Which representation is shown in the 3D view (loading picture,
  3D model, fallback picture) and whether it is animated (quality mode).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In the 3D view during the journey, the 3D team is visible at Santa's position in
  100% of checked injected instants (start, mid-flight, at a stop, near a pole, across the date
  line, finish), with Rudolph leading within 10° of Santa's heading.
- **SC-002**: Five of five test viewers can identify Rudolph and his glowing red nose in a
  screenshot of the followed 3D view without being told where to look.
- **SC-003**: The 3D view keeps the constitution's frame-rate targets with the animated model
  shown: 60 fps on a recent laptop and at least 30 fps on a mid-range phone.
- **SC-004**: The model download is at most 1 MB, and a visitor who stays in 2D downloads 0 bytes
  of it.
- **SC-005**: With the model download blocked, the 3D view still shows Santa (flat picture) at the
  expected position, and all existing automated checks of both views pass unchanged.
- **SC-006**: The 2D view looks and behaves exactly as before this change (existing 2D checks pass
  without modification).
- **SC-007**: 100% of model assets have a recorded CC0 (or project-made) source, visible in the
  repository and in the About information.

## Assumptions

- Santa himself is part of the model (sitting in the sleigh), as the description says "Santa on
  his sleigh".
- "Floating just above the surface" means a visually small altitude that keeps the model clear of
  the globe at all zoom levels; it is presentation only and not a simulated flight altitude.
- The follow tilt is a fixed, comfortable angle (around 50°) chosen during planning. Visitors
  still cannot tilt or rotate the map by hand (north stays up, as today); the tilt is applied
  only by Follow Santa in 3D and is removed when the visitor switches to 2D or re-enters 3D
  without following. The compass direction is not changed by following (see Clarifications).
- The existing low-quality mode (reduced motion or slow frames) is reused as is; no new setting or
  toggle is added.
- The existing "WebGL unavailable" and "3D cannot run" fallbacks stay as they are; this feature
  only adds the model on top of a working globe.
- The About information already lists data and map attributions; asset credits are added there.
- The model is stylised (cartoon-like), not photo-realistic, which suits the app and the size
  budget.
- Nothing about route data, the journey simulation or the server changes.
