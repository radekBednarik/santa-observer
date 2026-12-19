# Feature Specification: Starry Sky Around the Globe

**Feature Branch**: `023-starry-sky`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "As a user, when I am observing the gift giver in 3D mode (globe), and I am
zoomed sufficiently out, so that space around Earth is visible, I want to see stars. Ideally
realistic, but if not possible, I will be satisfied even with some distribution of stars across the
sky."

**Today (baseline)**: on the 3D globe the space around Earth is a flat dark blue colour with a soft
atmosphere halo around the planet. In low quality (reduced motion or a slow device) the halo is
switched off. There are no stars.

**Decisions (2026-12-19, from the user's interview)**:

- **Realism**: a **real star catalogue**: the naked-eye stars (to about magnitude 6, roughly 5,000
  stars) at their **true sky positions**, each drawn brighter and larger the brighter the star is, so
  constellations such as Orion or the Big Dipper are recognisable.
- **Motion**: the stars sit on the **celestial sphere**. Turning or tilting the camera moves them as
  the real sky would move, and Earth's rotation is taken into account at the **simulated moment**
  (live time or the preview time), so the stars behind Earth are the ones really there at that moment.
- **Look**: **true star colours** (blue-white, white, yellow, orange, red by star type), a **gentle
  twinkle** on some stars, and a faint **Milky Way** from a **real all-sky photograph**.
- **Intensity**: **subtle and natural**. Faint stars are barely visible and bright ones are small and
  crisp. The gift-bringer, his path and the globe stay the focus.
- **Where**: stars show **wherever space is visible**, at any zoom and tilt. Close in, Earth fills the
  view and no stars show.
- **Low quality and reduced motion**: the **stars stay**. In low quality the twinkle and the Milky Way
  are dropped. With reduced motion nothing twinkles.
- **Switch**: **none**. The stars are part of the 3D look, like the atmosphere.

## Clarifications

### Session 2026-12-19

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: Do stars show over Earth's night side, through the planet or the atmosphere halo? → A: No. Earth
  and its halo hide what is behind them, like the real view from space. Stars show only in empty space.
- Q: Do the stars change with the simulated time? → A: Yes. The sky turns once a sidereal day (about
  23 h 56 min) relative to Earth, so in the sped-up preview it visibly turns with Earth. A given
  instant always gives the same sky.
- Q: How do the stars move when the visitor rotates or tilts the camera? → A: Like the real sky seen
  by a camera in space: the stars are fixed in space, so the camera's own turn moves them across the
  screen exactly as it moves Earth's axis. Only Earth's sidereal rotation turns Earth under them.
- Q: How gentle is the twinkle? → A: About one star in five twinkles. Each one changes brightness by
  at most 25 % over a slow cycle of 2 to 6 seconds, at its own fixed rate and phase.
- Q: What about stars at the soft edge of the atmosphere halo? → A: They are dimmed by the halo as it
  thickens, so they fade out towards Earth's edge instead of stopping at a hard line.
- Q: Does zooming change how big the stars look? → A: No. Stars are infinitely far away: zoom changes
  only how much of the sky Earth covers.
- Q: Why is the 2D map out of scope (parity principle)? → A: The flat map fills the whole view and has
  no space around it, so there is nowhere to draw stars. The feature changes the 3D globe's backdrop,
  not what the visitor learns about the journey.
- Q: What if the Milky Way picture fails to load? → A: The stars still show, without the Milky Way.
  Nothing else is affected and no notice is shown.
- Q: Is the Milky Way picture downloaded on a phone or in 2D? → A: Only when the 3D globe shows it
  (high quality). Visitors who stay in 2D or in low quality never download it.
- Q: Does the twinkle depend on chance? → A: No. Which stars twinkle and how is fixed, so the same
  moment always looks the same and screenshots in tests are repeatable.
- Q: Do stars appear in the low-quality "flat" sky? → A: Yes: the stars stay in low quality; only the
  twinkle, the Milky Way and (as today) the atmosphere halo are dropped.
- Q: Is the sky credited? → A: Yes. The star catalogue and the Milky Way picture are listed in the
  About credits with their licences.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See a real starry sky around Earth (Priority: P1)

A visitor watches the gift-bringer on the 3D globe and zooms out until the whole planet is in view.
Instead of a flat dark blue backdrop, the space around Earth is full of small stars of different
brightness. A visitor who knows the sky can pick out Orion's belt or the Plough.

**Why this priority**: It is the core of the request. Without it nothing of the feature is visible.

**Independent Test**: Open the 3D globe at a fixed preview time, zoom out until space is visible and
check that stars are drawn in space, none over Earth, and that the brightest stars sit where the
catalogue puts them.

**Acceptance Scenarios**:

1. **Given** the 3D globe zoomed out so space is visible, **When** the view is drawn, **Then** stars
   are visible in the space around Earth and none are drawn over Earth or its atmosphere halo.
2. **Given** the same view, **When** the visitor compares stars, **Then** brighter catalogue stars
   look brighter and slightly larger than faint ones, and faint ones are barely visible.
3. **Given** the 3D globe zoomed in so Earth fills the view, **When** the view is drawn, **Then** no
   stars are visible.
4. **Given** the camera tilted towards the horizon, **When** a strip of space shows above Earth,
   **Then** stars show in that strip.
5. **Given** the 2D map, **When** the view is drawn, **Then** nothing changes compared to today.

---

### User Story 2 - The sky matches the moment and the camera (Priority: P1)

The visitor rotates the globe or the camera. The stars move with the view like a real sky seen from
space, staying fixed relative to Earth's axis. In the sped-up preview, the sky slowly turns as Earth
turns. At any given simulated moment the stars behind Earth are the ones really in that direction.

**Why this priority**: The user chose a real, positioned sky; a sky that ignores the camera or the
time would look pasted on and wrong.

**Independent Test**: For a fixed simulated instant and camera, compute where a known bright star
(e.g. Sirius or Polaris) must appear and check the drawn sky puts it there; change the instant by a
few hours and check the star moved by the expected angle.

**Acceptance Scenarios**:

1. **Given** a camera looking at the North Pole from above, **When** the view is drawn, **Then**
   Polaris is near the centre of the sky behind Earth (it stays almost still as time passes).
2. **Given** a fixed camera and simulated instant, **When** the view is redrawn, **Then** every star
   is in the same place (deterministic).
3. **Given** a fixed camera, **When** the simulated time moves on by about 6 hours, **Then** the
   stars have turned by about 90 degrees around Earth's axis relative to Earth.
4. **Given** the visitor drags to rotate or tilt the camera, **When** the view changes, **Then** the
   stars move with it smoothly, with no jump or lag.

---

### User Story 3 - Star colours, twinkle and the Milky Way (Priority: P2)

Looking closer, the visitor sees that some stars are bluish, most white or yellowish, and some orange
or reddish (Betelgeuse, Antares). A few stars gently twinkle. A faint band of the Milky Way crosses
the sky behind the stars, through Cygnus, Sagittarius and Crux, where it really is.

**Why this priority**: It turns a correct sky into a beautiful one, but the sky works without it.

**Independent Test**: At a fixed time and camera, check that star colours follow their type, that
twinkling changes some star brightness over time while others stay steady, and that the Milky Way
band runs through its true constellations.

**Acceptance Scenarios**:

1. **Given** a view with Orion, **When** it is drawn, **Then** Betelgeuse looks orange-red and Rigel
   blue-white.
2. **Given** high quality and no reduced motion, **When** time passes, **Then** some stars slowly
   change brightness by a small amount; no star flashes or disappears.
3. **Given** high quality, **When** space is visible, **Then** a faint Milky Way band shows behind
   the stars, along its true path, dimmer than the bright stars.
4. **Given** the Milky Way picture could not be loaded, **When** the view is drawn, **Then** the
   stars still show and nothing else changes.

---

### User Story 4 - Gentle on slow devices and for reduced motion (Priority: P2)

A visitor on a slow phone or with reduced motion turned on still sees the stars, but without
twinkle; in low quality the Milky Way is not downloaded or drawn. The animation of the journey stays
as smooth as before.

**Why this priority**: The app promises smooth animation on mid-range phones and respects reduced
motion; the sky must not cost that.

**Independent Test**: Switch to low quality and to reduced motion and check that stars show, nothing
twinkles, and no Milky Way picture is requested in low quality; measure frame cost before and after.

**Acceptance Scenarios**:

1. **Given** reduced motion, **When** time passes, **Then** the stars show and none change
   brightness.
2. **Given** low quality, **When** the 3D globe shows space, **Then** stars show, there is no Milky
   Way and the Milky Way picture is not downloaded.
3. **Given** quality changes from low to high during a visit, **When** the change takes effect,
   **Then** the twinkle and Milky Way appear without reloading the page.

### Edge Cases

- Switching between 2D and 3D: stars appear when entering 3D and are gone in 2D, with no leftovers.
- Losing and restoring the graphics context: the stars come back with the rest of the globe.
- A preview before departure or after the journey ends: the sky follows the simulated instant like
  everything else.
- Very wide or very tall windows and high-density screens: stars stay small points, never stretched
  or blurred, and spread evenly to the corners.
- The atmosphere halo's soft edge: stars fade naturally behind it and never pop through it.
- The home (North Pole) view and far-out zoom: stars fill all visible space around the small globe.
- The text-only view (no map): unchanged.
- Very bright light trails, the sleigh, labels and tiles: always drawn above the stars.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: On the 3D globe the system MUST draw stars in all visible space around Earth, at every
  zoom and camera tilt, and MUST NOT draw them over Earth or its atmosphere halo.
- **FR-002**: The stars MUST come from a real star catalogue: all stars of visual magnitude 6.0 or
  brighter (about 5,000) at their catalogue sky positions.
- **FR-003**: A star's drawn brightness and size MUST grow with its catalogue brightness, within a
  subtle range: the faintest barely visible, the brightest small and crisp, none larger than a few
  pixels.
- **FR-004**: The sky MUST be placed from the camera's view direction and the simulated instant (the
  live clock or the preview time), using Earth's sidereal rotation, so that the drawn direction of
  every star matches its true direction in space at that instant to within half a degree.
- **FR-005**: For the same simulated instant, camera and screen, every star MUST be in the same place
  with the same colour and base brightness every time (no randomness without a fixed seed). Only the
  twinkle's progress may differ, and with the twinkle off (reduced motion, low quality) the whole sky
  is identical.
- **FR-006**: The sky MUST follow every camera move (pan, rotate, tilt, zoom, fly-to, follow) in the
  same frame, with no lag or jump.
- **FR-007**: Star colours MUST follow the star's colour index (blue-white through white and yellow
  to orange-red), muted to stay natural.
- **FR-008**: In high quality and without reduced motion, a fixed subset of about one star in five
  MUST twinkle gently: a brightness change of at most 25 % over a 2 to 6 second cycle; no star may
  disappear or flash.
- **FR-009**: In high quality the system MUST draw a faint Milky Way from a real all-sky photograph,
  aligned with the star catalogue, behind the stars and dimmer than the bright stars.
- **FR-010**: In low quality the stars MUST still show; the twinkle and the Milky Way MUST be off, and
  the Milky Way picture MUST NOT be downloaded while the app stays in low quality.
- **FR-011**: With reduced motion, no star may change brightness over time.
- **FR-012**: If the Milky Way picture fails to load, the stars MUST still show, with no error notice.
- **FR-013**: The 2D map MUST look and behave as today.
- **FR-014**: The gift-bringer, his path, markers, labels, landmark highlights, tiles and panels MUST
  stay drawn above the sky.
- **FR-015**: The stars MUST return after the graphics context is lost and restored, and after
  switching 2D to 3D and back.
- **FR-016**: The About credits MUST name the star catalogue and the Milky Way picture with their
  sources and licences.
- **FR-017**: The star data and picture MUST be served by the app itself (no third-party request at
  run time) and work on both deployment targets.

### Key Entities

- **Star**: one catalogue star: sky position (right ascension, declination), brightness (visual
  magnitude) and colour index. Read-only data shipped with the app.
- **Milky Way picture**: one all-sky photograph in sky coordinates, matching the catalogue's
  positions. Downloaded only when drawn.
- **Sky orientation**: derived, not stored: the turn of the sky relative to Earth at a simulated
  instant (sidereal angle), combined with the camera's view direction.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: With the whole globe in view on a 1280x720 window, every catalogue star in the visible
  patch of sky is drawn (the globe camera sees about a twentieth of the sky, so at least 150 stars),
  and none over Earth.
- **SC-002**: For 10 named bright stars at a fixed instant and camera, each is drawn within half a
  degree of its true direction.
- **SC-003**: Moving the simulated time by 6 hours turns the sky by 90 degrees (within 0.5 degree)
  relative to Earth.
- **SC-004**: The sky adds no more than 5 % to the 3D view's processor cost per second while
  following the gift-bringer, measured side by side against the build without it, and the view still
  holds 60 fps on a recent laptop.
- **SC-005**: The sky adds at most 150 KB (compressed) to what a 3D visitor downloads in low quality,
  and at most 1 MB in high quality.
- **SC-006**: With the twinkle off, rendering the same instant and camera twice gives identical sky
  images (repeatable screenshots).
- **SC-007**: In the user's judgement the sky looks natural and recognisable (e.g. Orion is visible
  and correct) and does not distract from following the gift-bringer.

## Assumptions

- Data sources are free for self-hosted, non-commercial use with attribution: a public-domain or
  openly licensed bright-star catalogue (e.g. the Yale Bright Star Catalogue or the HYG database) and
  an openly licensed all-sky Milky Way photograph in equatorial (or convertible) coordinates. The
  exact choices and licence checks happen in planning.
- Star positions are fixed at the catalogue epoch (J2000). Proper motion and precession over 26 years
  shift stars by far less than half a degree and are ignored.
- The Sun, Moon and planets are out of scope; so are constellation lines and labels.
- Stars are seen from Earth's centre direction; parallax is irrelevant at this scale.
- The existing low-quality rules (reduced motion or a slow device) decide when extras are dropped;
  no new setting is added.
- Atmospheric effects as seen from the ground (stars dimming near the horizon, daylight hiding
  stars) do not apply: the view is from space.
