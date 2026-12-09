# Feature Specification: Day and Night on the Map – Time-Accurate Terminator and Sunlight

**Feature Branch**: `015-day-night-terminator`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "New feature: As a user, I want to see the globe have correct night and day visualization (of day and night part of the globe). It must be time accurate. There of should be a terminator dividing the night and day globe parts. Everything, including santa/jezisek layer must be appropriately iluminated/shaded depending on which part of globe the gift giver currently is. You will implement it by yourserlf, use speckit skills, including analyze and converge. After implementation is done, create PR wait for CI to pass, then merge and delete branch. Grill me now, after that you are on your own"

**Today (baseline)**: The map is lit the same everywhere. On the "night map" basemap the whole
Earth is uniformly dark; on the "satellite" basemap the whole Earth is in full daylight. The 3D
gift-giver models (Santa's sleigh and reindeer, Ježíšek with his cloud and angels, the floating
homes from specs/014) have fixed lighting that does not depend on where they are or what time it
is. The globe's atmosphere halo is uniform. Nothing shows where on Earth it is day and where it is
night, although the whole story (gifts delivered at local midnight) happens on the night side.

**Decisions (2026-12-09, from the user's interview)**:

- **Time source**: the sun position follows the **displayed clock** – the trusted real time when
  live, the simulated time in preview mode. Shading always matches the shown journey moment.
- **Views**: both the **2D map** and the **3D globe** show day and night.
- **Night look**: the night side is **darkened** and shows **city lights** (a night-lights imagery
  layer) that fade in as it gets dark.
- **Terminator**: a **soft twilight gradient** from sunset (sun at the horizon) to full night (sun
  18° below the horizon), covering civil, nautical and astronomical twilight. No hard line.
- **Gift-giver models**: lit by the **real sun direction** at their position: the sunlit side faces
  the sun by day, a dim moonlit/ambient look at night, a warm tint in twilight.
- **Also shaded**: 2D gift-giver markers and gift markers dim on the night side; country/city
  labels and borders dim on the night side; the Christmas lights path and the stardust trail
  (they are lights) **glow more strongly** on the night side and never dim.
- **Always on**: no new control; day and night are part of the map.
- **Low quality**: shading and terminator stay, **city lights are skipped** and updates are less
  frequent.
- **Polar night**: lighting is accurate, but the North Pole home stays **readable** – enough
  moonlight/ambient light plus the home's own lights (windows, tree, lantern) to look cosy, not
  black.
- **Atmosphere**: on the 3D globe the halo **follows the sun**: brighter on the sunlit limb, faint
  on the night limb.

## Clarifications

### Session 2026-12-09

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: How much may night-side dimming reduce markers, labels and borders? → A: Gift-giver and home
  markers keep at least 75% of their day brightness; gift markers, labels and borders keep at least
  55%. Dimming scales with the daylight level.
- Q: How strong is the full-night darkening and the day-side lift on the night map basemap? → A:
  Full night darkens the satellite imagery to about 15-25% of its day brightness with a slight
  blue tint (first set to 25-35%; tightened after the visual check, as bright desert at 30% still read
  as day); on the night map the day side is lifted so the day side is clearly lighter (at least
  15% luminance difference) while staying a "night map" style.
- Q: What happens if the city-lights imagery cannot be loaded? → A: The night side is shown
  darkened without city lights; no error notice is shown; nothing else is affected.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See where it is day and where it is night (Priority: P1)

A user opens the tracker on Christmas Eve and sees, on the globe and the flat map, which part of
the Earth is in daylight and which is in night, separated by a soft twilight band. The boundary
matches reality for the shown moment and moves westward as time passes, so the user can see the
gift giver flying along with the midnight side of the Earth.

**Why this priority**: This is the core of the request: a time-accurate day/night split with a
terminator. Every other story builds on the same sun position.

**Independent Test**: Fix the displayed clock to a known instant (e.g. a solstice noon UTC), open
both views on both basemaps and check that the sunlit hemisphere, the twilight band and the night
side sit where an astronomical reference says they should.

**Acceptance Scenarios**:

1. **Given** the displayed time is 2026-12-21 12:00 UTC, **When** the user views the 3D globe,
   **Then** the point under the sun (about 23.4° S, near 0° longitude) is in full daylight, the
   North Pole region is in night, the South Pole region is in daylight, and a soft twilight band
   separates day and night.
2. **Given** the same time, **When** the user switches to the 2D map, **Then** the same split is
   shown as the familiar curved day/night band on the flat map, matching the globe.
3. **Given** the user is watching live, **When** an hour passes, **Then** the terminator has moved
   about 15° of longitude westward without any page reload, and it never visibly jumps.
4. **Given** preview mode is running a simulated Christmas Eve, **When** the simulated clock moves,
   **Then** day and night follow the simulated time, not the real time.
5. **Given** the satellite basemap, **When** a region is in night, **Then** the imagery there is
   darkened and city lights appear; in twilight the city lights fade in gradually.
6. **Given** the night map basemap, **When** a region is in daylight, **Then** the day side is
   visibly lighter than the night side, so the terminator reads clearly on this dark basemap too.

---

### User Story 2 - The gift giver is lit by the sun where it flies (Priority: P1)

While following Santa (or Ježíšek) on the 3D globe, the user sees the model lit as if by the real
sun at its position: on the day side it is bright with sunlight from the sun's direction; in
twilight it gets a warm, low-angle light; on the night side it is dim and moonlit but still
clearly visible. In the 2D view the gift-giver marker dims a little on the night side.

**Why this priority**: The user explicitly asked that everything, including the gift-giver layer,
be lit according to where the gift giver currently is. Without it the model looks pasted on.

**Independent Test**: Place the displayed clock so the gift giver is in full day, in twilight, and
in full night, and compare the model's brightness and light direction in each.

**Acceptance Scenarios**:

1. **Given** the gift giver is on the day side, **When** the user views it in 3D, **Then** the side
   of the model facing the sun is brighter than the side facing away.
2. **Given** the gift giver is in deep night, **When** the user views it in 3D, **Then** it is
   noticeably darker than by day, has no direct sunlight, but its silhouette, colours and the
   sleigh's own lights (if any) remain clearly visible.
3. **Given** the gift giver crosses the terminator, **When** time passes, **Then** its lighting
   changes smoothly through a warm twilight tint, with no sudden jumps.
4. **Given** the 2D view, **When** the gift giver is on the night side, **Then** its marker is
   slightly dimmed compared with the day side, while staying easy to find.
5. **Given** Ježíšek mode, **When** the same situations occur, **Then** Ježíšek, his cloud and the
   angels are lit in the same way.

---

### User Story 3 - The rest of the map belongs to the same day and night (Priority: P2)

Labels, borders and delivered-gift markers on the night side are dimmed so the night reads as
night, while the Christmas lights path and the stardust trail glow more strongly there. The 3D
globe's atmosphere halo is bright on the sunlit edge and faint on the night edge.

**Why this priority**: Makes the whole scene consistent; it is polish on top of stories 1 and 2.

**Independent Test**: With a fixed displayed time, compare a label, a gift marker and a lights
segment on each side of the terminator, and the halo on the day and night limbs.

**Acceptance Scenarios**:

1. **Given** a country label on the day side and one on the night side, **When** the user views
   them, **Then** the night-side label is dimmer but still legible.
2. **Given** delivered-gift markers on both sides of the terminator, **When** the user views them,
   **Then** the night-side markers are dimmer.
3. **Given** the Christmas lights path crosses the terminator, **When** the user views it, **Then**
   the night part glows at least as strongly as the day part and never looks dimmed.
4. **Given** the 3D globe zoomed out, **When** the user looks at the halo, **Then** it is brighter
   on the sunlit limb than on the night limb.

---

### User Story 4 - Santa's home in polar night stays cosy (Priority: P3)

Before departure and after return Santa is parked at his floating home above the North Pole, which
in December is in polar night. The home is lit as night (no direct sun), but moonlight/ambient
light and the home's own warm lights keep it clearly visible and inviting. Ježíšek's Bethlehem
stable follows the real local day or night in Bethlehem.

**Why this priority**: Accurate lighting would otherwise make the most-watched pre-departure
scene look black. It is a narrow polish case.

**Independent Test**: Fix the displayed time to the countdown before departure, zoom in on the
home, and check it is in night lighting but clearly readable; repeat for Bethlehem by day and by
night.

**Acceptance Scenarios**:

1. **Given** the countdown before departure, **When** the user looks at the North Pole home in 3D,
   **Then** there is no direct sunlight, but the house, garage, stables, team and elves are clearly
   recognisable and the lit windows and tree stand out.
2. **Given** Ježíšek mode and Bethlehem in daylight, **When** the user looks at the stable,
   **Then** it is sunlit from the sun's direction.

---

### Edge Cases

- **Polar day/night**: around the December solstice the Antarctic has 24-hour daylight and the
  Arctic 24-hour night; both must show correctly with no wrap-around artefacts at the poles.
- **Date line / antimeridian**: the twilight band must be continuous across ±180° longitude in the
  2D map and on the globe.
- **2D map world copies**: when the flat map shows the world more than once side by side, every
  copy shows the same day/night split.
- **Fast preview**: if preview time runs much faster than real time, the terminator still moves
  smoothly with the shown time and never lags behind it by more than one update step.
- **Untrusted clock**: if time sync fails, the app already falls back to the device clock; the
  shading follows whatever time the app displays.
- **City lights unavailable** (imagery fails to load, or low quality): the night side is still
  darkened and the terminator still shown; the app shows no error notice for missing city lights.
- **View switch**: switching between 2D and 3D, or between basemaps, keeps the same day/night
  split at once, with no flash of an unshaded map.
- **3D not available**: the 2D fallback still shows day and night.
- **Reduced motion / tab return**: after the tab was hidden for a while, the shading jumps directly
  to the correct current state on return (no replay of missed movement).
- **Before start / after finish of the journey**: day and night are still shown for the displayed
  time; they do not depend on the journey being active.

## Requirements *(mandatory)*

### Functional Requirements

**Sun position and time**

- **FR-001**: The system MUST compute the sun's position (the point on Earth where the sun is
  overhead, and the sun's elevation at any location) from the displayed instant alone, as a pure
  function of time, accurate to within 0.1° for any date in the years 2000–2100.
- **FR-002**: The displayed instant used for the sun MUST be the same instant the rest of the app
  shows (trusted real time when live, simulated time in preview).
- **FR-003**: Day and night MUST update while the app runs so that the shown terminator is never
  more than 0.25° of longitude (1 minute of time) behind the displayed time in high quality, and
  never more than 1.25° (5 minutes) in low quality, without visible jumps when not catching up
  after a hidden tab.

**Day/night on the map**

- **FR-004**: Both the 2D map and the 3D globe MUST show the night side darkened and the day side
  undarkened, on both basemaps.
- **FR-005**: The transition MUST be a soft gradient from sun elevation 0° (no darkening) to −18°
  (full night darkening), without a drawn line.
- **FR-006**: On the night map basemap the day side MUST be visibly lighter than the night side (at
  least 15% luminance difference). On satellite, full night shows the imagery at about 15-25% of
  its day brightness with a slight blue tint.
- **FR-007**: In high quality the night side MUST show a city-lights layer whose strength follows
  the darkening (absent by day, fading in through twilight, full at night).
- **FR-008**: In low quality the city-lights layer MUST NOT be loaded or shown; the darkening and
  gradient MUST remain.
- **FR-009**: The day/night split MUST be continuous across the antimeridian and at both poles and
  identical in every world copy of the 2D map.
- **FR-010**: The day/night shading MUST NOT hide or cover the gift giver, its trail, the lights
  path, gifts, the home, or the app's panels and controls.

**Gift givers and models**

- **FR-011**: The 3D gift-giver models (Santa's team and sleigh, Ježíšek with cloud and angels) and
  the floating homes MUST be lit by a directional light from the real sun direction at their
  current position, with brightness following the sun's elevation there (full by day, warm and
  low in twilight, none at night).
- **FR-012**: At night the 3D models MUST keep a dim, cool ambient (moonlight-like) light so their
  shape and colours remain recognisable; their own emissive lights (windows, tree lights,
  lantern, star) MUST stay at full strength.
- **FR-013**: The model lighting MUST change smoothly as the gift giver moves or time passes.
- **FR-014**: In the 2D view the gift-giver marker and home marker MUST dim on the night side, keeping
  at least 75% of their day brightness, and be undimmed by day.

**Other layers**

- **FR-015**: Delivered-gift markers, country/city labels and country borders MUST dim on the night
  side, keeping at least 55% of their day opacity so they stay legible.
- **FR-016**: The Christmas lights path and the stardust trail MUST NOT dim on the night side and
  MUST glow more strongly there than by day.
- **FR-017**: On the 3D globe the atmosphere halo MUST be brighter on the sunlit limb than on the
  night limb and follow the sun as it moves.

**General**

- **FR-018**: The feature MUST be always on; it adds no new control or preference.
- **FR-019**: Any new imagery source (city lights) MUST be free for self-hosted non-commercial use,
  need no API key, be attributed, and be swappable through configuration.
- **FR-020**: The feature MUST keep the app within its frame-rate targets (60 fps on a recent
  laptop, 30 fps on a mid-range phone) in both views.

### Key Entities

- **Sun position**: for a given instant, the subsolar point (latitude, longitude) on Earth. From
  it, the sun's elevation at any location and the sun's direction as seen from any location are
  derived.
- **Daylight level**: for a location and instant, a value from full day to full night derived from
  the sun's elevation (0° to −18° twilight range). Drives map darkening, city lights, marker and
  label dimming, and model light strength.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For 20 reference instants spread across 2000–2100, the computed subsolar point is
  within 0.1° of an astronomical reference, and sunrise/sunset at 10 reference cities (sun at the
  horizon) falls within 1 minute of published times.
- **SC-002**: At a fixed instant, the boundary of the shown day side on both views lies within 1°
  of the true terminator at a sample of points (both views agree).
- **SC-003**: During a live session, the terminator visibly advances westward about 15° per hour
  and never lags the displayed time by more than 1 minute (high quality) or 5 minutes (low).
- **SC-004**: A viewer can tell at a glance, on both basemaps and in both views, which side of the
  Earth is day and which is night.
- **SC-005**: With the gift giver in full night, its 3D model is at least 40% darker than in full
  day but remains identifiable; in full day its sunlit side is brighter than its shaded side.
- **SC-006**: Frame rate in both views stays within the targets of the existing app (60 fps laptop,
  30 fps mid-range phone) with day/night enabled.
- **SC-007**: In low quality, no city-lights imagery is requested.

## Assumptions

- The sun is modelled with a standard low-precision solar ephemeris (accurate to well under 0.1°);
  refraction and the sun's disc size are ignored, so "sunset" means the sun's centre at 0°.
- Moonlight is a fixed, artistic ambient level, not a computed lunar phase or position.
- The city-lights imagery is a static annual composite (e.g. NASA "Black Marble"-style night
  lights); its regional brightness is not time-accurate, only its visibility is.
- Night darkening is a visual overlay on top of the basemap; it does not change the basemap
  selection or its data.
- The 2D view uses the same daylight level as the 3D view; there is no separate directional light
  for the 2D markers (they are flat pictures and only dim).
- The existing models from specs/003, 011, 012 and 014 are reused; only their lighting changes.
- "Always on" means there is no user setting; the feature cannot be disabled except by low quality
  removing city lights.
