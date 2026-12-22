# Feature Specification: Santa Claus Observer MVP

**Feature Branch**: `001-santa-observer-mvp`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Implement MVP of the Santa Claus Observer."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Watch Santa live on a 2D world map (Priority: P1)

During Christmas Eve night, a visitor opens the Santa Observer in their browser and sees a world
map with Santa's current position, the path he has already travelled, and the stop he is
heading to next. Santa moves smoothly along his route in real time, and a panel shows where he
is, where he goes next, when he will get there, and how many gifts he has delivered so far.

**Why this priority**: This is the core promise of the product. On its own it is a usable
MVP: a visitor can follow Santa live on Christmas Eve.

**Independent Test**: Open the app with the clock set to a moment during the journey. Check
that Santa is shown at the expected position for that moment, that the path and next stop are
correct, and that the gift counter matches the expected total.

**Acceptance Scenarios**:

1. **Given** the current time is during Santa's journey, **When** the visitor opens the app,
   **Then** the 2D map shows Santa at the position matching the current time, the travelled
   path, and the next stop.
2. **Given** the visitor is watching the map, **When** time passes, **Then** Santa's marker
   moves continuously along the route without jumps or freezes, and the info panel updates
   (current location, next stop, arrival countdown, gifts delivered).
3. **Given** Santa arrives at a stop, **When** the arrival time is reached, **Then** the stop is
   marked as visited and the gift counter increases by that stop's gift count.
4. **Given** the visitor has panned the map away from Santa, **When** they select "Follow
   Santa", **Then** the map re-centres on Santa and keeps him in view as he moves.

---

### User Story 2 - Watch Santa on a 3D globe and switch views (Priority: P2)

The visitor switches to a 3D globe and watches Santa travel over a rotating Earth. They can
switch back and forth between the 2D map and the 3D globe at any time and keep seeing the same
journey state.

**Why this priority**: The 3D view is a key product differentiator, but the live 2D view
already delivers the core value.

**Independent Test**: With a fixed clock, open the 3D view, check Santa's position and path
match the 2D view, then switch views several times and confirm the journey state, follow mode
and info panel stay consistent.

**Acceptance Scenarios**:

1. **Given** the visitor is in the 2D view, **When** they switch to the 3D view, **Then** the
   globe shows Santa at the same position, with the same travelled path, next stop and gift
   count.
2. **Given** "Follow Santa" is on, **When** the visitor switches between views, **Then** follow
   mode stays on and the camera is centred on Santa in the new view.
3. **Given** the visitor is in the 3D view, **When** they drag or zoom, **Then** the globe
   rotates and zooms smoothly and follow mode turns off until re-enabled.
4. **Given** the visitor's device cannot display the 3D globe, **When** they try to open the 3D
   view, **Then** they stay in the 2D view and see a short message explaining that 3D is not
   supported on their device.

---

### User Story 3 - Know what is happening before and after the journey (Priority: P3)

A visitor opens the app before Santa has set off or after he has finished. Before the
journey, they see Santa at the North Pole and a countdown to departure. After the journey,
they see that Santa has returned home and the final number of gifts delivered.

**Why this priority**: The app is visited weeks before Christmas. Without this, visitors
outside the journey window see a broken or empty experience.

**Independent Test**: Set the clock to a time before departure and to a time after the
journey ends, and check the North Pole state, countdown and final summary.

**Acceptance Scenarios**:

1. **Given** the current time is before departure, **When** the visitor opens the app, **Then**
   Santa is shown at the North Pole with a live countdown to departure (days, hours, minutes,
   seconds).
2. **Given** the countdown reaches zero while the app is open, **When** departure time
   arrives, **Then** Santa sets off and the live tracking begins without a page reload.
3. **Given** the journey has ended, **When** the visitor opens the app, **Then** Santa is shown
   back at the North Pole with the full route marked as visited and the final gift total.
4. **Given** the time is outside the journey window, **When** the visitor opens the app,
   **Then** they are offered a "Watch preview" option (see User Story 5).

---

### User Story 4 - See when Santa reaches the visitor's area (Priority: P4)

The visitor picks their city from a searchable list, or allows the browser to use their
location, and sees when Santa is expected to arrive in their area and how far away he
currently is.

**Why this priority**: A personal touch that increases engagement, but not required to
observe Santa.

**Independent Test**: With a fixed clock, select a known stop and check the displayed expected
arrival time and current distance against the route data. Repeat with a simulated browser
location near that stop, and with location permission denied.

**Acceptance Scenarios**:

1. **Given** the visitor opens "My location", **When** they type part of a city name, **Then**
   matching route stops are suggested and they can select one.
2. **Given** the visitor chooses "Use my location" and grants permission, **When** their
   location is determined, **Then** the nearest route stop is selected as their area and shown
   to them by name.
3. **Given** the visitor denies location permission or it cannot be determined, **When** they
   chose "Use my location", **Then** they see a friendly message and the city search remains
   available; nothing else in the app is affected.
4. **Given** the visitor has chosen an area, **When** Santa has not reached it yet, **Then**
   they see the expected arrival time in their local time and Santa's current distance from
   it, updating live.
5. **Given** Santa has already visited the chosen area, **When** the visitor views it,
   **Then** they see that Santa has already been there and at what time.
6. **Given** the visitor has chosen an area, **When** they return to the app later on the same
   device, **Then** their chosen area is remembered (the city, not their exact coordinates).

---

### User Story 5 - Watch a sped-up preview of the journey (Priority: P5)

Outside Christmas Eve, a visitor wants to see what the journey looks like. They start a
preview, which plays Santa's whole journey from departure, and choose how fast it runs. All
views, the info panel and "My location" behave exactly as they would during the live journey.

**Why this priority**: Lets visitors enjoy and share the app all year round, and lets the
owner demo and check the deployment before 24 December. Not needed for the live experience.

**Independent Test**: Outside the journey window, start the preview at the fastest speed and
check that Santa moves through the whole route in the expected time, that pausing freezes the
state, and that the state at a given preview time matches the live state for that same
journey moment.

**Acceptance Scenarios**:

1. **Given** the time is outside the journey window, **When** the visitor starts the preview,
   **Then** Santa departs from the North Pole and the journey plays from the start at the
   default speed.
2. **Given** the preview is playing, **When** the visitor picks a speed (1x, 60x or 600x),
   **Then** the journey continues from its current point at the new speed.
3. **Given** the preview is playing, **When** the visitor pauses, resumes or restarts it,
   **Then** the journey freezes, continues, or goes back to departure respectively.
4. **Given** the preview is running, **When** the visitor looks at the screen, **Then** a
   clearly visible "Preview" label and the simulated journey time are shown, so it cannot be
   mistaken for the live journey.
5. **Given** the preview is running, **When** the visitor exits it or the preview reaches the
   end, **Then** the app returns to the normal countdown or summary state.
6. **Given** the live journey is in progress, **When** the visitor opens the app, **Then** the
   preview is not offered and only the live journey is shown.

---

### Edge Cases

- The visitor's device clock is wrong by minutes or hours: Santa's position and countdowns
  must still match the real journey time.
- Santa crosses the International Date Line or the 180° meridian: the path and marker must not
  wrap the wrong way around the world or draw a line across the whole map.
- Santa travels near or over the poles: the path and marker must stay correct in both views.
- Stops with unusual time-zone offsets (e.g. +05:45, +13:00, +14:00, -09:30) are visited at
  their local midnight.
- Several stops share the same local midnight: they are visited in a sensible geographic order
  within that time slot, not all at the same instant.
- The visitor leaves the tab in the background for a long time and comes back: Santa must jump
  to the correct current position, not replay the missed movement.
- The visitor loads the app exactly at departure or exactly at the end of the journey.
- Map imagery or tiles fail to load (e.g. network issue): Santa, the path and the info panel
  stay visible and a non-blocking message tells the visitor the map could not be loaded.
- The visitor is on a small phone screen in portrait orientation: the map and info panel stay
  usable without horizontal scrolling.
- The visitor's browser location is far from any route stop (e.g. at sea or in a remote
  area): the nearest stop is still chosen and its distance from the visitor is shown.
- The visitor's browser does not support location or the request times out: city search is
  offered instead.
- The visitor reaches the end of the preview at high speed or switches views while the
  preview is playing: the preview state is kept, as in live mode.
- Departure time arrives while a visitor is watching the preview: the preview ends and the
  live journey takes over with a short message.

## Requirements *(mandatory)*

### Functional Requirements

**Journey and timing**

- **FR-001**: The system MUST model Santa's journey as an ordered list of stops, each with a
  location, a local-midnight arrival time, and a number of gifts delivered.
- **FR-002**: The journey MUST start when it is midnight at the first time zone to reach
  25 December (24 December 10:00 UTC) and MUST finish after the last time zone reaches
  midnight, with Santa returning to the North Pole.
- **FR-003**: Santa MUST arrive at each stop at that stop's local midnight on the night of
  24 to 25 December, within a tolerance that allows several stops in one time zone to be
  visited in sequence (at most 59 minutes after local midnight).
- **FR-004**: Santa's position, heading, current stop, next stop and gifts delivered MUST be
  determined only by the journey route and the current time, so every visitor sees the same
  state at the same moment.
- **FR-005**: Between stops, Santa MUST move along the shortest path over the Earth's surface,
  with his position updating at least once per second while visible.
- **FR-006**: The system MUST use a trusted time reference so that a wrong device clock (off by
  up to 24 hours) does not change what the visitor sees.

**2D map view**

- **FR-007**: Visitors MUST be able to see a 2D world map showing Santa's current position,
  the path already travelled, the remaining stops, and visited stops visually distinguished
  from upcoming stops.
- **FR-008**: Visitors MUST be able to pan and zoom the 2D map freely.

**3D globe view**

- **FR-009**: Visitors MUST be able to see a 3D globe showing the same information as the 2D
  map (Santa, travelled path, visited and upcoming stops).
- **FR-010**: Visitors MUST be able to rotate and zoom the 3D globe freely.

**Shared behaviour**

- **FR-011**: Visitors MUST be able to switch between the 2D map and the 3D globe at any time
  with a single action, without reloading the page and without losing the follow mode setting.
- **FR-012**: Visitors MUST be able to turn "Follow Santa" on and off. When on, the active view
  keeps Santa centred. Manual pan, zoom or rotation turns it off. (Zooming keeps it on since
  specs/026.)
- **FR-013**: An info panel MUST show Santa's current location (or "in flight to <next
  stop>"), the next stop, the countdown to the next arrival, the number of stops visited out of
  the total, and the total gifts delivered so far.
- **FR-014**: Visitors MUST be able to select any stop on the map or globe to see its name,
  country, arrival time shown in the visitor's own time zone, and gift count.
- **FR-015**: If the 3D globe cannot be displayed on the visitor's device, the system MUST keep
  the visitor in the 2D view and show a short explanatory message.
- **FR-016**: The last view used (2D or 3D) MUST be remembered on the same device and restored
  on the next visit.

**Outside the journey window**

- **FR-017**: Before departure, the system MUST show Santa at the North Pole with a live
  countdown to departure, and MUST start live tracking automatically when departure time is
  reached.
- **FR-018**: After the journey ends, the system MUST show Santa back at the North Pole, the
  full route as visited, and the final gift total.

**Preview mode**

- **FR-023**: Outside the live journey window, visitors MUST be able to start a preview that
  plays the full journey from departure, with selectable speeds of 1x, 60x and 600x, and
  pause, resume, restart and exit controls.
- **FR-024**: During the preview, Santa's state MUST be identical to the live state at the
  same journey moment, and both views, the info panel and "My location" MUST work as in live
  mode.
- **FR-025**: The preview MUST be clearly labelled as a preview and show the simulated journey
  time. It MUST NOT be available while the live journey is in progress.

**My location**

- **FR-026**: Visitors MUST be able to choose their area by searching route stops by city
  name.
- **FR-027**: Visitors MUST be able to choose their area by sharing their browser location;
  the nearest route stop then becomes their area. Location access MUST only be requested after
  the visitor explicitly asks for it.
- **FR-028**: If location access is denied or fails, the system MUST show a friendly message
  and keep city search available, with no other impact on the app.
- **FR-029**: For the chosen area, the system MUST show the expected arrival time in the
  visitor's local time and Santa's live distance from it, or the time Santa visited if he has
  already been there.
- **FR-030**: The visitor's exact location MUST NOT leave their device and MUST NOT be stored.
  Only the chosen stop MAY be remembered on the visitor's own device.

**Platform and access**

- **FR-019**: The app MUST work in the latest two versions of Chrome, Firefox and Safari on
  desktop and mobile, with layouts usable from 360 px wide phone screens up to desktop.
- **FR-020**: The app MUST be freely accessible without sign-up, login or personal data
  collection.
- **FR-021**: The app MUST show correct attribution for any map or imagery data it uses.
- **FR-022**: The system MUST be self-hostable on the project's home server and runnable with
  a single start command.

### Key Entities

- **Stop**: A place Santa visits. Has a name, country, geographic location, time-zone offset,
  scheduled arrival time (local midnight, adjusted for ordering), and gift count.
- **Route**: The ordered list of all stops for one Christmas, plus the departure and return
  point (North Pole) and the departure and finish times. Versioned per year.
- **Journey State**: Santa's state at a given moment: phase (before departure, in flight,
  at a stop, returned), position, heading, last visited stop, next stop, time to next arrival,
  stops visited count and gifts delivered total. Derived from the Route and the current time.
- **View Preferences**: The visitor's chosen view (2D or 3D), follow-mode setting and chosen
  area (a stop, never raw coordinates), kept only on their own device.
- **Preview Session**: A simulated playback of the journey: current simulated journey time,
  speed (1x, 60x, 600x) and playing/paused status. Exists only while the visitor uses it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor sees Santa's current position within 3 seconds of opening
  the app on a typical home broadband connection.
- **SC-002**: For any given moment of the journey, the position and gift count shown in the 2D
  and 3D views are identical, and match the expected values from the route within 1 km and
  0 gifts difference.
- **SC-003**: Switching between the 2D and 3D views takes under 2 seconds and keeps the same
  journey state and follow mode in 100% of attempts.
- **SC-004**: Santa's movement looks smooth: no visible jumps during normal viewing, at least
  30 frames per second on a mid-range phone and 60 on a recent laptop.
- **SC-005**: With the device clock set up to 24 hours wrong, the displayed position still
  matches the real journey time.
- **SC-006**: The self-hosted service handles at least 200 visitors watching at the same time
  without slowing down for any of them.
- **SC-007**: In a hallway test, at least 9 out of 10 people can find where Santa is now, where
  he goes next and how many gifts he has delivered within 30 seconds, without instructions.
- **SC-008**: Every arrival at a stop happens within 59 minutes after that stop's local
  midnight, verified across the full route.
- **SC-009**: At 600x speed, the preview plays the complete journey from departure to return
  in under 3 minutes, and the state shown at any preview moment matches the live state for
  that journey moment.
- **SC-010**: A visitor can find out when Santa reaches their area in under 20 seconds, using
  either city search or their browser location.

## Assumptions

- Santa's journey follows the popular tradition: he departs from the North Pole, visits
  places around their local midnight on the night of 24 to 25 December, moving from east to
  west, and returns to the North Pole when finished.
- The MVP route contains roughly 200 to 400 stops (capitals and major cities across all
  inhabited time zones), enough to feel global without overwhelming the map.
- Gift counts per stop are illustrative estimates based on population, not real data.
- The route for a given year is prepared before Christmas and does not change during the
  journey; there is no live operator controlling Santa.
- The interface is in English only for the MVP.
- Visitors have an internet connection; offline use is out of scope.
- No user accounts, social sharing, sound effects, notifications or admin interface are in
  the MVP.
- "My location" is approximated to the nearest route stop; arrival times for places that
  are not stops are out of scope.
- The audience is families and children, so the content stays friendly and simple.
- Expected traffic is small (friends, family, local network visitors), consistent with
  hosting on a home server.
