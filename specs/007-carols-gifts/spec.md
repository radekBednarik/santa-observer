# Feature Specification: Carols, a World-Sized Gift Count and Falling Gifts

**Feature Branch**: `007-carols-gifts`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Lets implement feature of several improvements: 1) When user observers/follows the Santa, he will hear carols. The volume will be proportional to distance of camera to the santa. CLoser - louder. User can turn off the sound. 2) The santa should give total number of gifts as there are people on Earth. Get the current number of people on Earth and spread the increment of given gifts, so that in the end the number at least roughly equals the number of people 3) User cannot see, that santa is givin gifts. Only counter increments. So, when watching the Santa in 3D, there should be wrapped gifts "falling" from the sleigh. They will of course gradually disappear, but make the animation convincing."

**Today (baseline)**: The app is silent. The route has 340 stops. Each stop carries a gift count
of 20% of the city's population, so about 180 million gifts are delivered over the whole night.
The "Gifts delivered" counter stands still while Santa flies. It jumps by the stop's whole gift
count at the moment he arrives. A stop lasts 20 s. Nothing in either view shows gifts leaving the
sleigh.

**Decisions (2026-12-06, from the user)**:

- **World population source**: a sourced estimate of the world population for the Christmas of
  the route's year (about 8.3 billion for 2026, UN World Population Prospects) is **built into the
  route data** when the route is generated. It is the same for every visitor and needs no network
  call at runtime.
- **How the total is spread**: the night's total equals the world population figure. About
  **half** is delivered at stops: each stop's count is scaled up in proportion to its population,
  standing for the region around it. The other **half** is delivered **in flight while Santa is
  over land**, so the counter climbs smoothly between stops. When the night ends the counter shows
  exactly the world population figure.
- **Land detection**: when the route is generated, each leg is checked against a free coastline
  dataset. The over-land stretches of each leg are stored in the route data. The app does not
  work out land and sea while running.
- **Carols**: 2-4 short carol recordings that are public domain or CC0 ship with the app, with
  credits. They play one after another in a loop.
- **When carols play**: whenever Santa is in the air or at a stop and sound is on, in both views
  and in the preview. The volume depends on how far the camera is from Santa: louder when closer,
  close to silent from far away. In 2D the camera distance is derived from the zoom level and from
  how far Santa is from the centre of the map, on the same volume scale as 3D. Switching views
  therefore does not make the volume jump.
- **Default and control**: sound is **on by default**. Browsers allow sound only after the user
  interacts with the page, so it starts at the first interaction. A speaker button turns sound
  off and on, and the choice is remembered.
- Audio **pauses while the tab is hidden** and resumes when it is shown again.
- **Falling gifts (3D only)**: in the 3D view, wrapped gifts drop from the sleigh. A steady
  trickle falls while Santa flies over land (matching the counter), and a bigger burst falls
  during each stop. Each gift tumbles, falls with gravity and air drag, then fades and shrinks
  away.
- **2D parity exception**: the 2D view does not show falling gifts. It is a top-down icon map in
  which falling objects cannot be read. The 2D view still shows the same counter and plays the
  same carols.
- **Reduced motion**: when the visitor's device asks for reduced motion, fewer gifts fall. They
  do not tumble, and they fade out sooner.

**Decision (2026-12-06, from the user, after the first implementation)**: a **first visit**
(nothing saved yet) opens on the **satellite map**, in the **3D globe**, with **Follow Santa** and
**Behind Santa** on. Returning visitors keep what they saved. A field missing from preferences
saved by an earlier version keeps its earlier fallback (night map, Behind Santa off), so the new
defaults never change a returning visitor's setup. Without a usable globe the first visit falls
back to the satellite 2D map, as any 3D choice does.

## Clarifications

### Session 2026-12-06

The user asked for no further questions after the interview. These were resolved with the
recommended option and recorded here.

- Q: Is the counter always a whole number, and how is "exactly the world figure" kept when
  scaling? → A: Always a whole number. Stop counts are scaled with largest-remainder rounding.
  The in-flight count is rounded down at every instant and reaches its exact share at the end of
  the last over-land stretch.
- Q: Where does the speaker button live, and is it in every view? → A: With the other map
  controls. It is shown in 2D, 3D and the status view, and hidden only when the device has no
  audio support.
- Q: How big do falling gifts look when the camera is far away? → A: They scale with the
  sleigh's on-screen size, so they stay in proportion to the sleigh at any zoom. They are too
  small to notice when the whole globe is in view.
- Q: Does the per-stop "Gifts" figure in stop details show the scaled count? → A: Yes. It shows
  the scaled stop count, the same number the counter jumps by on arrival.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The gift counter reaches the world's population (Priority: P1)

A visitor watches the "Gifts delivered" counter over the night. It climbs smoothly while Santa
flies over land, jumps at each stop, and at the end shows the number of people on Earth.

**Why this priority**: The core promise is "a gift for everyone". The counter is visible in every
view and on every device, including when no map can be shown.

**Independent Test**: With the preview at fixed instants (before departure, mid-flight over land,
mid-flight over the ocean, at a stop, after return), read the counter and compare it with the
expected values computed from the route data.

**Acceptance Scenarios**:

1. **Given** the night has not started, **When** the visitor opens the app, **Then** the counter
   shows 0.
2. **Given** Santa is flying over land between two stops, **When** time moves forward by a few
   seconds, **Then** the counter increases without waiting for the next stop.
3. **Given** Santa is flying over open sea, **When** time moves forward, **Then** the counter does
   not change.
4. **Given** Santa arrives at a stop, **When** the arrival instant passes, **Then** the counter
   increases by that stop's gift count.
5. **Given** Santa is back home, **When** the visitor reads the counter or the after-journey
   summary, **Then** it equals the world population figure in the route data.
6. **Given** two visitors look at the same instant, in any view, **When** they compare counters,
   **Then** the counters are identical.

---

### User Story 2 - Hearing carols that get louder near Santa (Priority: P2)

A visitor follows Santa. After the first tap or click, carols play. Zooming in close to the sleigh
makes them louder. Zooming far out makes them fade to near silence. The speaker button turns the
sound off, and it stays off on the next visit.

**Why this priority**: It adds atmosphere to the existing watching experience, but the app is
complete without it.

**Independent Test**: With a fake audio output, put the camera at several distances from Santa
and check that the volume falls as the distance grows. Toggle the speaker button and reload to
check that the setting is remembered.

**Acceptance Scenarios**:

1. **Given** sound is on (default) and the visitor has not interacted with the page, **When** the
   page loads, **Then** no audio plays and no browser error is shown. **When** the visitor first
   taps, clicks or presses a key, **Then** the carols start.
2. **Given** carols are playing, **When** the camera moves closer to Santa, **Then** the volume
   goes up. **When** it moves away, **Then** the volume goes down.
3. **Given** the camera is very far from Santa (whole globe in view), **When** carols play,
   **Then** they are barely audible or silent.
4. **Given** carols are playing, **When** the visitor presses the speaker button, **Then** sound
   stops within half a second and the button shows sound is off. **When** they reload, **Then**
   sound stays off.
5. **Given** carols are playing, **When** the visitor switches between 2D and 3D at the same place,
   **Then** the volume does not jump noticeably.
6. **Given** carols are playing, **When** the tab is hidden, **Then** audio pauses. **When** the
   tab is shown again, **Then** it resumes.
7. **Given** Santa is before departure or back home, **When** the visitor is on the page, **Then**
   no carols play.

---

### User Story 3 - Seeing gifts fall from the sleigh in 3D (Priority: P3)

A visitor watches Santa on the 3D globe. Wrapped gifts drop from the back of the sleigh: a few
while he flies over land and a flurry while he is at a stop. Each gift tumbles as it falls and
fades away below the sleigh.

**Why this priority**: It makes delivery visible, but it is decoration on top of the counter.

**Independent Test**: In the 3D view at a fixed preview instant during a stop, and over land in
flight, check that gift objects are in the scene, that they move downward over time, and that
each one disappears within its lifetime. Over the ocean, check that no new gifts appear.

**Acceptance Scenarios**:

1. **Given** the 3D view while Santa is at a stop, **When** the visitor looks at the sleigh,
   **Then** wrapped gifts are dropping from it.
2. **Given** the 3D view while Santa flies over land, **When** the visitor looks at the sleigh,
   **Then** a light trickle of gifts drops from it.
3. **Given** the 3D view while Santa flies over sea, **When** the visitor looks, **Then** no new
   gifts start falling (those already falling finish their fall).
4. **Given** a gift has started falling, **When** its lifetime passes, **Then** it has fully faded
   out and is gone from the scene.
5. **Given** the device asks for reduced motion, **When** gifts fall, **Then** fewer gifts appear
   and they do not tumble.
6. **Given** the 2D view, **When** Santa delivers, **Then** no falling gifts are drawn (parity
   exception) and the counter still updates.

### User Story 4 - A first visit opens on the satellite globe behind Santa (Priority: P3)

A visitor opens the app for the first time. It shows satellite imagery on the 3D globe, already
following Santa from behind.

**Why this priority**: It makes the first impression the most striking view, but it changes no
feature.

**Independent Test**: Open the app with nothing saved and check the selected map, view, Follow
Santa and Behind Santa. Then change one and reload.

**Acceptance Scenarios**:

1. **Given** nothing is saved, **When** the visitor opens the app, **Then** the satellite map,
   the 3D globe, Follow Santa and Behind Santa are selected.
2. **Given** a first visit where the visitor switches to the night map, **When** they come back,
   **Then** the night map is kept.
3. **Given** preferences saved by an earlier version without a map or Behind Santa choice,
   **When** the visitor comes back, **Then** they see the night map with Behind Santa off, as
   before.
4. **Given** a device that cannot show the globe, **When** a first-time visitor opens the app,
   **Then** the satellite 2D map is shown.

### Edge Cases

- **Before departure / after return**: the counter shows 0 or the full total. No carols play and
  no gifts fall.
- **Preview time jump**: the counter jumps to the value for the new instant. Gifts that were
  falling may vanish or keep falling. No burst of make-up gifts is spawned for the skipped time.
- **Very short hops** (5-12 s): stop bursts and the in-flight trickle still behave. The counter
  stays non-decreasing.
- **Legs crossing the date line or a pole**: land detection and in-flight counting work the same.
- **Leg entirely over sea**: no in-flight gifts on that leg. The counter is flat during it.
- **Audio file fails to load**: the app keeps working silently. The next carol is tried and no
  error dialog appears. The speaker button still works.
- **Device without audio support**, or audio blocked permanently: the app works silently and the
  speaker button is hidden or disabled.
- **3D not available** (fallback to 2D or the status view): the counter works and carols play in
  2D. In the status view (no map) the volume uses a fixed moderate level.
- **Low-end phone**: the number of gifts in the air at once is capped so the frame rate targets
  hold.
- **Camera exactly at Santa** or under the minimum distance: the volume is at its maximum and does
  not exceed it.

## Requirements _(mandatory)_

### Functional Requirements

**Gift count**

- **FR-001**: The route data MUST include a world population figure for the route's year, with
  its source named in the attribution.
- **FR-002**: The total delivered over the night (stop gifts plus in-flight gifts) MUST equal the
  world population figure exactly.
- **FR-003**: Stop gifts MUST add up to about half the total (between 40% and 60%), shared out in
  proportion to each stop's population.
- **FR-004**: In-flight gifts MUST be delivered only while Santa is over land, using over-land
  stretches stored in the route data, and spread evenly over the over-land flight time of the
  night.
- **FR-005**: The delivered count MUST be a pure function of route data and the instant. It MUST
  never decrease as time moves forward, and MUST be 0 before departure and the full total after
  return. It MUST be a whole number at every instant. Stop counts MUST be scaled with
  largest-remainder rounding, and the in-flight part MUST be rounded down until its last
  over-land stretch ends.
- **FR-006**: The counter, the stop details and the after-journey summary MUST show the new
  figures in both views and in the status view. Stop details MUST show the scaled stop count.

**Carols**

- **FR-007**: The app MUST ship 2-4 carol recordings that are public domain or CC0, credited in the
  About panel. They MUST play in sequence and loop.
- **FR-008**: Sound MUST be on by default. Audio MUST NOT start before the visitor's first
  interaction with the page.
- **FR-009**: A speaker button MUST turn sound off and on, reflect its state for assistive
  technology, and the choice MUST be remembered across visits. It MUST sit with the other map
  controls and be available in 2D, 3D and the status view.
- **FR-010**: Volume MUST depend only on the camera's distance to Santa (in the status view, which
  has no camera, a fixed moderate level). It MUST be at its maximum
  at or below a near distance, silent at or beyond a far distance, and never increase as the
  distance grows.
- **FR-011**: In 2D, the camera distance MUST be derived from the zoom level and Santa's ground
  distance from the map centre, so that the 2D and 3D volumes match for the same view to within a
  small tolerance.
- **FR-012**: Volume changes MUST be smoothed (no clicks or audible steps).
- **FR-013**: Carols MUST play only while Santa is between departure and return. This applies in
  both views and in the preview.
- **FR-014**: Audio MUST pause while the page is hidden and resume when it is visible again,
  if sound is on.
- **FR-015**: Audio failures (missing file, decode error, no audio support) MUST NOT break the app
  or show an error dialog.

**First visit**

- **FR-023**: With no saved preferences (or none that can be read), the app MUST open on the
  satellite map in the 3D globe with Follow Santa and Behind Santa on. Saved preferences MUST win,
  and a field missing from them MUST keep its earlier fallback (night map, Behind Santa off). When
  the globe cannot be shown the first visit MUST fall back to the 2D view.

**Falling gifts**

- **FR-016**: In the 3D view, wrapped gift objects MUST be released from the sleigh at a steady
  low rate while Santa is over land in flight, and at a higher rate while he is at a stop. None
  are released over sea, before departure or after return.
- **FR-017**: Each gift MUST start near the sleigh with its velocity, tumble, fall under gravity
  with air drag, and fade and shrink to nothing within a fixed lifetime (a few seconds).
- **FR-018**: Gifts MUST vary in wrapping colour, ribbon and size so they do not look identical.
  Any randomness MUST be seeded so a given scenario looks the same in tests. Gift size MUST
  scale with the sleigh's on-screen size.
- **FR-019**: The number of gifts in the air at once MUST be capped. Falling gifts MUST NOT bring
  the view below the frame rate targets of the constitution.
- **FR-020**: With reduced motion requested, fewer gifts MUST fall, without tumbling, with a
  shorter lifetime.
- **FR-021**: The 2D view MUST NOT draw falling gifts (parity exception, recorded in the
  decisions).
- **FR-022**: Falling gifts are display only. They MUST NOT affect the counter or Santa's state.

### Key Entities

- **World population figure**: number of people for the route's year, with source. Lives in the
  route data.
- **Stop gift count**: per stop. Now scaled so that stops together carry about half the world
  figure.
- **Over-land span**: for a leg, a time window (start and end offset into the leg's flight) during
  which Santa is over land. A leg has zero or more spans.
- **In-flight delivery rate**: gifts per second of over-land flight, set so that in-flight gifts
  add up to the world figure minus the stop total.
- **Sound preference**: on/off, saved with the other view preferences.
- **Falling gift**: a visual-only object with a start time, start position and velocity, spin,
  look and lifetime.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: After return, the counter shows exactly the world population figure in the route
  data (about 8.3 billion).
- **SC-002**: Over a whole-night sweep, the counter never decreases, and it changes on more than
  90% of the seconds Santa spends over land.
- **SC-003**: Volume at the closest follow distance is at least 10 times the volume when the whole
  globe is in view.
- **SC-004**: Pressing the speaker button silences the audio within 0.5 s, and the choice survives
  a reload in 100% of runs.
- **SC-005**: For the same view, 2D and 3D volumes differ by no more than 10% of the full volume.
- **SC-006**: With falling gifts active, the 3D view still meets 60 fps on a recent laptop and
  30 fps on a mid-range phone.
- **SC-007**: In a user check, a watcher of the 3D view during a stop can tell that gifts are
  being dropped without being told.
- **SC-008**: No audio plays before the first interaction, and no console errors result from
  autoplay blocking.

## Assumptions

- The world population estimate comes from UN World Population Prospects (or a similar free,
  citable source) for the route's year. "Roughly equals the number of people" is met by matching
  this figure exactly.
- The coastline dataset is free for self-hosted use (for example Natural Earth, public domain).
  It is used only when the route is generated and is not shipped to the browser.
- Land detection resolution of about 1-2 km along the flight path is enough. Small islands under
  that size may be missed.
- Carol recordings come from sources such as Musopen or Wikimedia Commons with a clear public
  domain or CC0 licence. Their total size stays within a few megabytes and they load lazily, so
  the first page load is not slowed.
- The 20 s stops, arrival times and route geometry are unchanged. Only gift counts and the new
  data fields change, so the route data version goes up.
- Near and far distances for volume are tuned in planning. The intent is that following (the
  default close view) is loud and the whole-globe view is silent.
