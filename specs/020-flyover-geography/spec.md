# Feature Specification: Flyover Geography

**Feature Branch**: `020-flyover-geography`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "As a user, when I am following the gift giver on 3D globe, especially with higher vantage point, where I can see the earth curvature, I want to know and see, what continents/countries and other interesting geographical locations I am flying over/or can see."

**Today (baseline)**: The map names countries only at middle heights (from roughly a
continent-sized view down to a region-sized view) and cities only close up. Seen from high above,
where the globe's curvature shows, it names nothing at all: no continents, no oceans, no seas, no
mountain ranges, deserts or famous sights. The journey summary panel says where the gift-bringer
flies to next, but not what lies below him right now.

**Decisions (2026-12-14, from the user's interview)**:

- **Both**: a live **"Flying over"** row in the journey summary panel, **and** new names on the
  map itself for what is in view.
- **Kinds of places named on the map**: **continents and oceans** (with the big seas), **natural
  regions** (mountain ranges, deserts, big lakes, big rivers, peninsulas, island groups and similar)
  and a curated set of **about 60 famous landmarks** worldwide. The existing country and city names
  stay as they are.
- **Readout wording**: **country + region**, for example "Brazil · South America",
  "Pacific Ocean", "Sahara · Algeria".
- **Landmarks**: an **icon with the name**; tapping or clicking a landmark shows a short **fact
  card**.
- **Height**: names **scale with the camera's height**: seen from far out only the biggest things
  (continents, oceans) are named, larger; closer in, seas, natural regions and landmarks appear;
  close up, the existing country and city names take over. Fewer and larger names the higher the
  camera is, so the globe stays uncluttered.
- **Both views**: the readout and the new names appear in the **2D map and the 3D globe**.
- **Always on**: no new switch; the names thin out by height on their own.
- **Parked**: the "Flying over" row is **hidden while the gift-bringer is on the ground** (delivering
  at a stop or standing at a pit stop); the stop details already say where he is.
- **No "in view" list**: the panel names only what is directly below; the map's names show what the
  visitor can see.

## Clarifications

### Session 2026-12-14

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: What does the readout say over land that is inside a named natural region and inside a
  country? → A: "<region> · <country>", for example "Sahara · Algeria". Outside any natural region
  it says "<country> · <continent>". Only regions that are also named on the map count, and when
  several overlap the smallest one wins (a mountain range inside a desert beats the desert).
- Q: What does it say over water? → A: The name of the sea or bay the point is in, if any
  (e.g. "Mediterranean Sea", "Bay of Bengal"), else the ocean's name (e.g. "Pacific Ocean"). Over a
  big lake it names the lake and the country, like a natural region ("Lake Victoria · Uganda").
- Q: What if a point is on land but in no country (e.g. Antarctica or a disputed strip)? → A: The
  continent alone ("Antarctica"); if not even a continent is known, the nearest ocean's name; the
  row is never blank while flying.
- Q: What does the landmark fact card hold? → A: The landmark's name, its country, and one short
  sentence about it (at most about 140 characters), with a close button. It opens over the map like
  the stop details, does not stop "Follow" and closes on Escape, the close button or a tap on the
  map elsewhere.
- Q: Where does the row sit in the panel? → A: Right after "Next stop" and before "Arrives in",
  labelled "Flying over": what is below him next to where he is heading.
- Q: How often does the readout change? → A: It follows the journey time like the other facts
  (at least once per shown second), and since it depends only on the gift-bringer's position it is
  the same for every visitor at the same instant.
- Q: Do the region names on the map follow the curve of the region (e.g. along a mountain range)?
  → A: No; each region is named once at a fixed label point inside it, like the country names, in
  an italic, letter-spaced style so that it reads as geography, not as a city or country.
- Q: Rivers are lines, not areas: do they count for the readout? → A: No. Rivers (and other line
  features such as long mountain chains drawn as lines) are named on the map only; the readout
  uses areas (continents, countries, oceans, seas, lakes, natural regions drawn as areas).
- Q: How are "far out", "middle" and "close in" heights measured? → A: By the map's zoom, the same
  in both views: far out is the whole globe in view; the middle tier starts at the globe's tilted
  follow view (horizon and curvature in view), so the user's main view names the seas, regions
  and landmarks around the gift-bringer; close in is about 800 km across or less. (Revised during
  implementation: a 4,000 km threshold left the tilted follow view with no new names at all.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Know what lies below (Priority: P1)

While the gift-bringer is flying, a visitor opens the journey summary panel and reads a "Flying
over" row that names the country and continent below him, or the sea or ocean when he is over
water, or the natural region and country when he crosses one (a desert, a mountain range, a big
lake).

**Why this priority**: It answers the user's question directly and works at any camera height, in
both views and in the text-only view, even when no names fit on the map.

**Independent Test**: Set the journey to fixed instants while the gift-bringer is over known places
(over France, over the Pacific Ocean, over the Mediterranean Sea, over the Sahara) and check the
row's text; set it to an instant while he delivers gifts and check the row is gone.

**Acceptance Scenarios**:

1. **Given** the gift-bringer is flying over land inside a country and outside any named natural
   region, **When** the visitor looks at the panel, **Then** a "Flying over" row reads
   "<country> · <continent>", e.g. "France · Europe".
2. **Given** he is flying over open ocean, **When** the visitor looks at the panel, **Then** the row
   reads the ocean's name, e.g. "Pacific Ocean".
3. **Given** he is flying over a named sea or bay, **When** the visitor looks at the panel, **Then**
   the row reads that sea's name, e.g. "Mediterranean Sea", not the ocean's.
4. **Given** he is flying over a named natural region inside a country, **When** the visitor looks
   at the panel, **Then** the row reads "<region> · <country>", e.g. "Sahara · Algeria".
5. **Given** he is delivering gifts at a stop or standing at a pit stop, **When** the visitor looks
   at the panel, **Then** no "Flying over" row is shown.
6. **Given** he crosses a coast, **When** the visitor watches the panel, **Then** the row changes
   from the sea to the country (or back) within a second of journey time of the crossing.

---

### User Story 2 - See the big picture from high above (Priority: P2)

A visitor follows the gift-bringer on the 3D globe and zooms far out until the curvature shows. The
globe now names the continents and oceans in view, in large, calm lettering. As the visitor zooms in,
the big seas and the natural regions in view get their names, and later the existing country and
city names take over.

**Why this priority**: It is the "see" half of the request and the reason the user asked: the
high-vantage view is the one with no names today.

**Independent Test**: Put the camera at a fixed far-out height over a known part of the globe and
check that the continents and oceans in view are named and that no city names show; move to a
middle height and check that seas and natural regions in view appear; repeat in the 2D map.

**Acceptance Scenarios**:

1. **Given** the 3D globe seen from far out (the whole globe or most of it in view), **When** the
   visitor looks at it, **Then** every continent and ocean whose label point faces the camera is
   named, unless two names would overlap.
2. **Given** the same far-out view, **When** the visitor looks at it, **Then** no sea, natural
   region, landmark or city names are shown.
3. **Given** a middle height (roughly one continent fills the view), **When** the visitor looks at
   it, **Then** the big seas and the natural regions in view are named and the continent names have
   faded out.
4. **Given** the 2D map at the same heights, **When** the visitor looks at it, **Then** the same
   kinds of places are named as on the globe.
5. **Given** a name lies on the far side of the globe, **When** the visitor looks at it, **Then**
   that name is not shown.
6. **Given** the globe's tilted follow view (the closest-out view while following, horizon and
   curvature in view), **When** the visitor looks at it, **Then** the seas, natural regions and
   landmarks in view are named around the gift-bringer.

---

### User Story 3 - Spot famous landmarks (Priority: P3)

Closer in, small landmark icons appear with names (Mount Everest, the Pyramids of Giza, the Grand
Canyon, the Great Wall...). Tapping one shows a short fact card.

**Why this priority**: A delightful extra on top of the geography; only meaningful once the
continents, oceans and regions are named.

**Independent Test**: Put the camera at a middle height over Egypt and check that the Pyramids of
Giza show with an icon and a name; tap it and check the fact card shows its name, country and a
sentence; close it and check following still runs.

**Acceptance Scenarios**:

1. **Given** a landmark is in view at a middle or close height, **When** the visitor looks at the
   map, **Then** its icon and name are shown, unless they would overlap a more important name.
2. **Given** a landmark is shown, **When** the visitor taps or clicks it, **Then** a fact card opens
   with the landmark's name, its country and one short sentence about it.
3. **Given** the fact card is open, **When** the visitor presses Escape, the close button or taps
   the map elsewhere, **Then** the card closes.
4. **Given** "Follow" is on, **When** the visitor taps a landmark, **Then** following continues and
   the camera does not jump.
5. **Given** the far-out view, **When** the visitor looks at the globe, **Then** no landmark icons
   are shown.

---

### Edge Cases

- **Night map and satellite map**: every new name stays legible on both basemaps (the same way the
  existing country names do: lighter on imagery, with a darker halo).
- **Overlapping names**: when names would collide, the more important kind wins: continents and
  oceans over seas and regions, those over landmarks, and the gift-bringer, stops, gifts and
  refreshment markers are never hidden by the new names.
- **Taps near the gift-bringer or a stop**: landmark icons never take a tap away from a stop or the
  gift-bringer: where they overlap, the stop or the gift-bringer wins.
- **Poles and the date line**: the readout is correct over the North Pole ("Arctic Ocean"), over
  Antarctica and when the gift-bringer crosses the date line.
- **Tiny islands**: over an island too small to be in the bundled outlines, the readout names the
  surrounding sea or ocean; this is accepted.
- **Ježíšek mode**: the same readout and names, computed from his position.
- **Text-only view** (no map possible): the "Flying over" row appears there too, as part of the
  panel; there are no map names to show.
- **Before departure and after return**: the panel with the row is not shown (unchanged).
- **Pit stop and air drop**: during an air drop he is flying, so the row is shown; while standing at
  a pit stop it is hidden.
- **Low quality mode** (slow devices): the names still appear; no animation is added for them.
- **Labels data fails to load**: the map and the panel work as today; the "Flying over" row is
  hidden rather than wrong, and no error is shown to the visitor.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While the gift-bringer is flying (between a take-off and the next landing, air drops
  included), the journey summary panel MUST show a "Flying over" row, right after "Next stop" and
  before "Arrives in". While he is on the ground (delivering at a stop or standing at a pit stop),
  the row MUST NOT be shown.
- **FR-002**: The readout MUST be a pure result of the gift-bringer's position: the same position
  always gives the same text, in both views, in the text-only view and for every visitor.
- **FR-003**: Only areas count for the readout (rivers and other line features never do). Over land inside a named natural region, the readout MUST read "<region> · <country>";
  over other land inside a country, "<country> · <continent>"; over land in no country, the
  continent's name. When several named regions contain the point, the smallest one MUST be used.
- **FR-004**: Over water, the readout MUST read the name of the sea or bay containing the point, if
  any, else the name of the ocean. Over a named big lake, it MUST read "<lake> · <country>".
- **FR-005**: The readout MUST never be blank while shown: a point matching no outline MUST fall
  back to the nearest ocean's name.
- **FR-006**: The map MUST name the continents and the oceans, the big seas, a set of natural regions
  (mountain ranges, deserts, big lakes, big rivers, peninsulas, island groups and similar) and about
  60 famous landmarks spread over every inhabited continent.
- **FR-007**: The names MUST be tiered by camera height: from far out (the whole globe in view)
  only continents and oceans; from the globe's tilted follow view (the horizon and the curvature in
  view) and closer, down to a view about one continent across,
  seas, natural regions and landmarks, with the continent names gone; close in, the existing country
  and city names as today. Ocean names MAY stay longer than continent names. Higher tiers MUST use
  larger lettering than lower ones.
- **FR-008**: Names on the far side of the globe MUST NOT be shown, and overlapping names MUST be
  resolved by priority (continents and oceans, then seas and regions, then landmarks) so that no two
  names overlap.
- **FR-009**: The new names MUST NOT hide the gift-bringer, the stops, the delivered gifts or the
  refreshment markers, and MUST NOT take taps or clicks away from them.
- **FR-010**: Each landmark MUST show an icon with its name. Tapping or clicking it MUST open a fact
  card with the landmark's name, its country and one sentence of at most about 140 characters. The
  card MUST close on Escape, its close button, or a tap elsewhere on the map, and opening it MUST NOT
  turn off "Follow" or move the camera.
- **FR-011**: Region, sea and ocean names MUST look like geography (for example italic and spaced
  out), distinct from the country and city names; landmark names MUST be distinct from stop names.
- **FR-012**: The new names MUST stay legible on both the night map and the satellite map.
- **FR-013**: The readout and the new names MUST work in the 2D map and on the 3D globe.
- **FR-014**: The new names and the readout MUST be always on; no new control is added.
- **FR-015**: All place data (outlines, label points, landmark facts) MUST be bundled with the app
  and come from freely licensed sources compatible with self-hosting, credited where the licence
  asks; no paid service or key is needed.
- **FR-016**: The "Flying over" row MUST be available to assistive technology as part of the panel's
  list of facts, with its label; the landmark fact card MUST be reachable and closable by keyboard
  and announced as a dialog.
- **FR-017**: If the place data cannot be loaded, the app MUST work as without this feature: the
  "Flying over" row is hidden and the map shows no new names, with no error shown to the visitor.
- **FR-018**: All place names and facts MUST be in English, like the rest of the interface.

### Key Entities

- **Geographic area**: a named outline on the globe with a kind (continent, ocean, sea, natural
  region of some type, lake, country), a label point and the camera height range where its name is
  shown.
- **Landmark**: a named point with its country, a kind (natural or built), one short fact and an
  icon.
- **Flyover readout**: the text naming what lies below the gift-bringer at one instant; derived from
  his position, never stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a test set of at least 20 fixed positions (land in different continents, open
  ocean, seas, natural regions, a lake, Antarctica, the North Pole), the readout gives the expected
  text for every one.
- **SC-002**: In a far-out view of the globe, at least 2 continent or ocean names are visible on the
  side facing the camera, from any direction, and no city or landmark names are shown.
- **SC-003**: In a middle-height view over each inhabited continent, at least 3 sea, region or
  landmark names are visible and no two names overlap.
- **SC-004**: A visitor can open and close a landmark fact card in two actions (tap, then close) and
  following continues throughout.
- **SC-005**: Adding the names does not lower the frame rate below the project's targets (60 fps on
  a recent laptop, 30 fps on a mid-range phone) in either view, and the extra download for the place
  data stays under 600 KB compressed.
- **SC-006**: The first map view appears no later than without this feature (the place data loads
  after the map is shown, not before).

## Assumptions

- "Countries" stay named by the existing map labels; this feature adds country names only in the
  readout, as the user chose.
- Outlines can be coarse (good at world and continent scale, not at street scale): a readout that
  is off by a few kilometres right at a coast or border is acceptable.
- The set of natural regions is curated to what is recognisable from high above (a few dozen to a
  couple of hundred names), not every named hill or bay.
- The fact card reuses the look of the existing stop details card.
- The readout uses the gift-bringer's position as the app already computes it; no new journey logic.
