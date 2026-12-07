# Feature Specification: Festive Enhancements – Gifts on Visited Cities, a Proper Sleigh, a Lit-Up Trail and a Christmas Interface

**Feature Branch**: `011-festive-enhancements`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Enhancements feature: This feature will contain several improvements/enhancements: 1) Each location (city) that Santa already visited, will get a nice object on top of it, like wrapped gif box of something, which will mark te visited cities. 2) sleigh and santa must be more realistic - if needed, look up on web some examples, how Santa's sleigh actually can look like. It must at least - allow Santa to sit in the front; have a big bag (or bags) of gifts on the back; Santa will hold reins and will sit on the front. 3) lines that are drawn along the route the santa has already made should be more festive and colourful and dynamic - not just simple yellow line 4) web app interface should be made more festive, inline with Christmas theme. You will implement all of this alone. Use speckit skills, including analyze and converge. After implementation is done, create PR, wait for Ci/CD to pass and then merge and delete branch. You can grill me with questions now, after that you are on your own"

**Today (baseline)**: The route has 340 stops. A visited stop is drawn as a slightly larger gold
dot, an upcoming stop as a small pale-blue dot and the next stop as a white dot with a warm ring.
The path Santa has already flown is a thin, plain gold line. In the 3D globe Santa is a team of a
small toy sled, a standing Santa figure placed on it and nine reindeer (Rudolph with a glowing
nose in front). Santa does not sit, holds no reins and carries no sack. In the 2D map Santa is a
flat top-down sleigh picture. The interface is a dark navy page with gold accents and the
device's standard font; nothing about it says "Christmas" apart from the content.

**Decisions (2026-12-07, from the user)**:

- **Visited-city marker**: in the 2D map, a flat wrapped-gift picture replaces the gold dot of
  every visited city. In the 3D globe, a real three-dimensional wrapped gift box (paper, ribbon
  cross, bow; varied colours) stands on top of every visited city. When Santa arrives at a city
  its gift appears with a short celebratory "pop".
- **Sleigh and Santa**: a new, more realistic sleigh team is **built for this app** (not
  downloaded), modelled on classic Christmas sleigh illustrations: an ornate curved body with a
  high scrolled front and curled runners, a front bench where Santa **sits**, Santa **holding
  reins** that run forward to the reindeer, and a **big sack (or sacks) of gifts** with wrapped
  presents piled on the back. The existing reindeer and Rudolph's glowing nose stay.
- **2D sleigh picture**: redrawn to match the new sleigh (Santa seated in front with reins, gift
  sacks at the back), so both views show the same sleigh.
- **Travelled trail**: a **string of Christmas lights** – a dark-green wire with multicolour
  bulbs (red, green, gold, blue) along the whole path Santa has flown. The bulbs twinkle and the
  lit pattern chases forward along the string towards Santa.
- **Festive interface**: full festive restyle – red, green and gold palette, a festive display
  typeface for headings, ornamental panel decoration (holly, garland edges), festive buttons and
  a gentle **snowfall** over the page.
- **Snowfall**: on by default, with a switch that turns it off; the choice is remembered. It is
  off automatically when the visitor's device asks for reduced motion or when the app has
  lowered rendering quality on a slow device.

## Clarifications

### Session 2026-12-07

The user asked for no further questions after the interview. These were resolved with the
recommended option and recorded here.

- Q: Does the 2D gift picture also appear in the 3D globe? → A: No. In the 3D globe the 3D gift
  stands on the visited city instead of the picture. If the 3D gifts cannot be drawn (the 3D
  model failed), the globe falls back to the flat gift pictures so visited cities stay marked.
- Q: Are the 340 visited-city gifts all the same colour? → A: No. Each city gets one of a fixed
  set of wrapping colours, chosen by the city's place in the route, so a given city always shows
  the same colour for every visitor and on every visit.
- Q: How big are the gifts on visited cities? → A: Small enough that neighbouring cities stay
  readable when the whole world is in view, growing gently as the visitor zooms in, never larger
  than the sleigh.
- Q: What happens to the "next stop" and "My location" markers? → A: Unchanged. The next stop
  keeps its white dot with a warm ring, the chosen My location stop keeps its cyan ring, and
  upcoming stops keep their small dots. Only visited cities change to gifts.
- Q: What do the Christmas lights do under reduced motion or low quality? → A: The string and
  its coloured bulbs are still drawn, but the bulbs stay lit and still (no twinkle, no chase).
- Q: Where does the snowfall switch live? → A: With the other map controls (next to the sound
  button), as a snowflake button. It is also shown in the status view.
- Q: Does the snowfall cover the panels? → A: It falls over the whole page but never blocks
  clicks or taps and never covers text so densely that it becomes hard to read.
- Q: What exactly limits the arrival "pop" after a time jump? → A: A gift pops only when its
  arrival happened less than one second of real time ago at normal pace; at most 3 pops run at
  once, and any further arrivals in the same frame appear without a pop.
- Q: How "gentle" is the snowfall? → A: At most 80 flakes on screen at once (40 on narrow
  screens), small (2 to 6 px), semi-transparent, drifting slowly down (a flake takes at least
  8 seconds to cross the screen).
- Q: What is out of scope? → A: Sound, carols, the falling-gift animation, camera behaviour and
  route data are unchanged; no new screens or panels are added apart from the snowflake button.

## User Scenarios & Testing _(mandatory)_

### User Story 1 – Visited cities are marked with gifts (Priority: P1)

A visitor watching Santa sees every city he has already visited topped with a wrapped gift: a
flat gift picture in the 2D map, a small 3D gift box standing on the city in the 3D globe. When
Santa arrives at a city, its gift pops into place.

**Why this priority**: it makes Santa's progress readable at a glance and is the most visible
new content: every visitor sees it, in both views, at every moment of the night.

**Independent Test**: open the preview at a fixed instant part-way through the night. Every
visited city shows a gift (2D: gift picture; 3D: gift box); no upcoming city does. Advance the
preview past an arrival: the new city gains its gift with a short pop.

**Acceptance Scenarios**:

1. **Given** the 2D map part-way through the night, **When** the visitor looks at a visited
   city, **Then** it shows a wrapped-gift picture instead of a gold dot, and upcoming cities keep
   their small dots.
2. **Given** the 3D globe part-way through the night, **When** the visitor zooms to a visited
   city, **Then** a 3D wrapped gift box stands on top of it.
3. **Given** Santa is about to arrive at a city, **When** he arrives, **Then** that city's gift
   appears with a short pop (grows past its size and settles) in the current view.
4. **Given** the preview is moved backwards in time, **When** cities become unvisited again,
   **Then** their gifts disappear and their dots return.
5. **Given** the 3D model failed to load, **When** the visitor is on the globe, **Then** visited
   cities still show the flat gift pictures.

---

### User Story 2 – A sleigh that looks like Santa's sleigh (Priority: P1)

A visitor following Santa in the 3D globe sees a classic Christmas sleigh: an ornate curved body
with a scrolled front and curled runners, Santa sitting on the front bench holding the reins, the
reins running to the reindeer, and a big sack of gifts with presents piled behind him. The 2D
map shows a matching flat sleigh picture.

**Why this priority**: Santa is the centre of the app; the user called out the current sled and
standing figure as not good enough.

**Independent Test**: open the 3D globe at a fixed instant with Follow Santa on and zoom in.
Check that Santa is seated at the front of the sleigh, holds reins that reach the reindeer, and
that a big sack of gifts sits at the back. Switch to 2D and check the flat picture shows the same
arrangement from above.

**Acceptance Scenarios**:

1. **Given** the 3D globe zoomed in on Santa, **When** the visitor looks at the sleigh, **Then**
   Santa sits on a bench at the front of the sleigh, facing the direction of travel.
2. **Given** the same view, **Then** two reins run from Santa's hands forward to the reindeer
   team.
3. **Given** the same view, **Then** a big sack (or sacks) of gifts with wrapped presents sits on
   the back of the sleigh, behind Santa.
4. **Given** the same view, **Then** the sleigh has a curved body with a high scrolled front and
   runners that curl up at the front.
5. **Given** the 2D map, **When** the visitor looks at Santa, **Then** the flat sleigh picture
   shows the sleigh from above with Santa in front and the sacks at the back, pointing in the
   direction of travel.
6. **Given** the team animates (bob, gallop, bank in turns), **Then** Santa, reins, sack and
   gifts move with the sleigh and gifts still fall from the back of the sleigh.

---

### User Story 3 – A trail of Christmas lights (Priority: P2)

The path Santa has already flown is drawn as a string of Christmas lights: a dark-green wire with
red, green, gold and blue bulbs that twinkle and chase towards Santa.

**Why this priority**: it replaces a plain line with a lively, festive one, but the journey stays
readable without it, so it ranks after the markers and the sleigh.

**Independent Test**: open the preview part-way through the night in each view. The flown path
shows a wire with multicolour bulbs; over a few seconds the lit pattern moves along the string.
With reduced motion turned on, the bulbs stay lit and still.

**Acceptance Scenarios**:

1. **Given** Santa has flown part of the route, **When** the visitor looks at the flown path in
   2D or 3D, **Then** it is drawn as a dark-green wire with bulbs in at least four colours (red,
   green, gold, blue) at even spacing on screen.
2. **Given** normal motion settings, **When** the visitor watches for a few seconds, **Then** the
   bulbs twinkle and the lit pattern visibly moves along the string towards Santa.
3. **Given** reduced motion or low quality, **Then** the string and bulbs are shown without any
   twinkle or movement.
4. **Given** any zoom level, **Then** bulbs keep the same on-screen spacing and size, and the
   string still reads as a line when the whole world is in view.

---

### User Story 4 – A Christmas interface (Priority: P2)

The page around the map looks like Christmas: red, green and gold colours, a festive typeface for
headings, panels decorated with holly and garland edges, festive buttons, and gentle snow falling
over the page that the visitor can switch off.

**Why this priority**: it sets the mood for the whole app, but the map content matters more.

**Independent Test**: open the app in each screen (countdown, live map, status view, about
panel): headings use the festive typeface, panels carry holly or garland decoration, buttons use
the festive palette, and snow falls. Press the snowflake button: snow stops, and stays off after a
reload.

**Acceptance Scenarios**:

1. **Given** any screen, **Then** headings use the festive typeface, panels carry festive
   decoration, and colours come from a red, green and gold palette on a dark night background.
2. **Given** a first visit with normal motion, **Then** gentle snow falls over the page.
3. **Given** snow is falling, **When** the visitor presses the snowflake button, **Then** the snow
   stops; **When** they reload, **Then** it stays off; pressing again turns it back on.
4. **Given** the device asks for reduced motion, or the app lowered rendering quality, **Then**
   no snow falls, whatever the switch says.
5. **Given** snow is falling, **Then** every button, panel and map gesture still works exactly as
   without snow.
6. **Given** the restyled interface, **Then** all text keeps at least the contrast it needs to
   stay readable (WCAG AA) and every control keeps a visible keyboard focus.

### Edge Cases

- **Before the night starts** (countdown): no city is visited, so no gifts and no trail; the
  festive interface and snowfall still apply.
- **After the night ends**: every city shows its gift and the whole route is a string of lights.
- **Preview jumps** (fast forward, restart, jump to a later time): many cities change at once;
  gifts appear without a burst of simultaneous pops (pops only for arrivals seen while
  watching at normal pace) and disappear when time moves backwards.
- **Very zoomed out**: 340 gifts must not cover one another into a blob; they stay small and the
  map stays readable.
- **Gifts on the far side of the globe** are hidden like the other markers.
- **Near the poles in 2D**: gift pictures and the lit trail obey the same display limits as the
  existing markers and path.
- **Slow device or reduced motion**: lights still, no snow, 3D gifts drawn without the pop.
- **WebGL context loss and restore** (specs/010): the sleigh, the 3D gifts and the trail come
  back after a restore.
- **No map at all** (status view): no map content to change; the festive interface, the snowfall
  and its switch still apply.
- **A failure to build the new 3D sleigh**: the flat sleigh picture stays as Santa in the globe,
  as today when the model fails.

## Requirements _(mandatory)_

### Functional Requirements

**Visited-city gifts**

- **FR-001**: In the 2D map, every visited city MUST be shown as a wrapped-gift picture instead
  of the visited dot. Upcoming cities, the next stop and the My location ring MUST look as today.
- **FR-002**: In the 3D globe, every visited city MUST show a three-dimensional wrapped gift box
  (paper, ribbon cross and bow) standing on the city. The flat gift pictures MUST NOT be shown at
  the same time in the globe unless the 3D drawing is unavailable.
- **FR-003**: Each city's gift MUST use one of a fixed set of at least four wrapping colours,
  chosen by the city's place in the route, so the same city always shows the same colour.
- **FR-004**: A city MUST count as visited from the instant Santa arrives there, exactly as the
  existing visited state does, and MUST lose its gift when the shown time moves back before that
  arrival.
- **FR-005**: When Santa arrives at a city while the visitor watches at normal pace, its gift
  MUST appear with a short pop lasting under one second. Under reduced motion or low quality the
  gift appears without the pop. Only arrivals less than one second of real time old pop, and at
  most 3 pops run at once, so a jump in time never starts a burst of pops.
- **FR-006**: Gift markers MUST stay small enough at whole-world zoom that neighbouring cities do
  not merge into one shape, MUST grow gently when zoomed in, and MUST never be drawn larger than
  the sleigh team.
- **FR-007**: 3D gifts on the far side of the globe MUST be hidden, like the other markers.

**Sleigh and Santa**

- **FR-008**: The 3D sleigh MUST have a curved body with a high scrolled front, a front bench and
  runners that curl up at the front, in classic red with gold trim.
- **FR-009**: Santa MUST sit on the front bench facing forward, in a red suit with white trim, a
  white beard and a red hat with a white bobble.
- **FR-010**: Santa MUST hold two reins that run from his hands forward to the reindeer team.
- **FR-011**: A big sack (or sacks) of gifts with wrapped presents MUST sit on the back of the
  sleigh behind Santa.
- **FR-012**: The new sleigh, Santa, reins and sack MUST move as one with the existing animations
  (bob, bank in turns), and falling gifts MUST still leave from the back of the sleigh.
- **FR-013**: The existing reindeer team, its gallop and Rudolph's glowing nose MUST be kept.
- **FR-014**: The team MUST keep its current on-screen size rules and its fallback: until it is
  ready, or if it fails, the flat sleigh picture is shown.
- **FR-015**: The flat 2D sleigh picture MUST be redrawn to match: seen from above, Santa in
  front, reins running forward, sacks at the back, pointing in the direction of travel.
- **FR-016**: Downloaded 3D files that are no longer shown (the old sled and the standing Santa)
  MUST be removed from the app together with their credits; the remaining credits MUST stay
  accurate.

**Christmas-lights trail**

- **FR-017**: The flown path MUST be drawn in both views as a string of Christmas lights: a
  dark-green wire with bulbs in at least four colours (red, green, gold, blue) evenly spaced on
  screen. It MUST cover exactly the same path as today's line, with the same display limits.
- **FR-018**: With normal motion, the bulbs MUST twinkle and the lit pattern MUST move along the
  string towards Santa, changing at least twice a second.
- **FR-019**: Under reduced motion or low quality, the string and bulbs MUST be drawn still, all
  bulbs lit.
- **FR-020**: The trail MUST stay visible on both the night map and the satellite map.

**Festive interface**

- **FR-021**: The interface MUST use a red, green and gold palette on a dark night background,
  replacing today's navy and gold accents, on every screen (countdown, live map, status view,
  panels, preview controls, about panel, notices).
- **FR-022**: Headings and the app title MUST use a festive display typeface shipped with the app
  (no third-party font service at runtime), under a free licence, with a readable fallback.
  Body text MUST stay in a plain readable typeface.
- **FR-023**: Panels MUST carry festive decoration (for example holly leaves and berries, a
  garland or candy-stripe edge) that does not cover their content.
- **FR-024**: Buttons and toggles MUST use the festive palette and keep their pressed and focus
  states clearly visible.
- **FR-025**: Gentle snow MUST fall over the page by default: at most 80 small (2 to 6 px),
  semi-transparent flakes at once (40 on narrow screens), each taking at least 8 seconds to cross
  the screen. It MUST never block clicks, taps or map gestures.
- **FR-026**: A snowflake button with the other map controls (and in the status view) MUST turn
  snowfall off and on; the choice MUST be remembered between visits. A visitor who saved
  preferences with an earlier version MUST get snowfall on.
- **FR-027**: No snow MUST fall while the device asks for reduced motion or the app runs at low
  quality, whatever the switch says. The switch still shows and remembers the visitor's choice.
- **FR-028**: All text MUST meet WCAG AA contrast against its background, and every control MUST
  keep a visible keyboard focus and its accessible name.

**General**

- **FR-029**: Every change MUST be display only: Santa's position, timing, counters and stop data
  MUST be unchanged.
- **FR-030**: The app MUST keep its frame-rate targets (60 fps on a recent laptop, at least 30 fps
  on a mid-range phone) with all of the above shown, and MUST recover all of it after a WebGL
  context loss and restore.
- **FR-031**: New assets (typeface and any pictures) MUST have licences compatible with
  self-hosted use and MUST be credited in the About panel where credit is due.

### Key Entities

- **Visited-city gift**: one per visited stop. Attributes: the stop, its wrapping colour (from the
  stop's place in the route), whether it is visited, and when its pop started (if any).
- **Sleigh team**: sleigh body, seated Santa, reins, gift sack and presents, reindeer and
  Rudolph. Display only; placed and sized by the existing rules.
- **Light string**: the flown path plus a bulb pattern (four colours in a fixed order) and an
  animation phase that moves the lit pattern towards Santa.
- **Festive preferences**: the snowfall switch, stored with the other view preferences.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: At any instant, 100% of visited cities show a gift and 0% of upcoming cities do, in
  both views (checked at a fixed preview instant).
- **SC-002**: A new arrival's gift appears within one frame of the arrival and its pop ends within
  one second.
- **SC-003**: In a zoomed-in 3D view, an observer can point out Santa seated at the front, the
  reins reaching the reindeer, and the sack of gifts at the back, in all of 3 of 3 checks (front,
  side and rear angles).
- **SC-004**: With normal motion, the light pattern on the trail visibly changes at least twice a
  second; with reduced motion it does not change at all over 5 seconds.
- **SC-005**: Every screen of the app shows the festive palette, the festive heading typeface and
  at least one festive decoration.
- **SC-006**: Snowfall is on for first visits, off within one frame of pressing the switch, and
  remembered after a reload in 100% of tries.
- **SC-007**: All text passes WCAG AA contrast checks; all controls stay reachable and usable with
  snowfall on.
- **SC-008**: Frame rate with all features shown meets the existing targets (60 fps laptop,
  30 fps mid-range phone); the app still drops to low quality on slow devices rather than
  stuttering.
- **SC-009**: All existing automated checks (unit, end-to-end, accessibility, licence and
  vulnerability checks) pass.

## Assumptions

- "Visited" keeps its existing meaning: a stop is visited from Santa's arrival instant.
- The new sleigh, Santa, reins and sack are built in the app from simple shapes in a stylised,
  toy-like look consistent with the reindeer, not as a photo-realistic model; "more realistic"
  means a recognisable classic Christmas sleigh with Santa seated and holding reins.
- The festive typeface is a free-licence font bundled with the app (for example an SIL Open Font
  Licence display font). Body text keeps the device's system font for readability.
- Snowfall is purely decorative, drawn above the map and below nothing interactive in the input
  sense: it never captures input.
- The 3D gift boxes on visited cities and the 3D sleigh share the same drawing layer and the same
  failure fallback (flat pictures).
- Preferences gain one field (snowfall) with a default of on; older saved preferences keep all
  their other values.
- No new server-side service is needed; this is a browser-only change.
