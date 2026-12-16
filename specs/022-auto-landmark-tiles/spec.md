# Feature Specification: Automatic Landmark Tiles

**Feature Branch**: `022-auto-landmark-tiles`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "As a user, when I am observing the gift giver travelling over the 3D
globe and there are visible any landmarks, I want the tile with information about the landmark
automatically open. If there are more than one landmarks in the viewport, cycle between them. If
there is no landmark visible, do not display anything. The specific landmark, which has currently an
information tile being displayed, must be highlighted, so that I know, which where the landmark is
on the globe. User can trigger this behaviour on/off in the settings. This will be disabled on
mobile, since it would obscure much of the free viewport."

**Today (baseline)**: 61 landmarks are drawn as icons from the middle height down (feature 020).
Tapping one opens its tile (a card with photo, name, country and one fact, features 020 and 021).
Nothing opens by itself, and an open tile does not show which icon it belongs to.

**Decisions (2026-12-16, from the user's interview)**:

- **When**: on the 3D globe, only while **following** the gift-bringer ("Behind" included) and only
  while he is travelling.
- **Switch**: a **round icon button** beside the sound and snowfall buttons, crossed out when off.
  There is no new settings screen. **On by default**; the choice is remembered.
- **Pace**: each tile stays **10 seconds**.
- **Order**: landmarks not shown yet come first, the nearest to the gift-bringer first among them;
  then the round repeats. A single landmark's tile stays open while it is visible.
- **Leaving the view**: the tile **moves on at once**, or closes when nothing else is visible.
- **Visitor's own tiles win**: while a tile or panel the visitor opened is open, automatic tiles
  pause; they continue once it is closed.
- **Closing an automatic tile** skips that landmark for as long as it stays in view; the others
  continue after a short pause.
- **Highlight**: a larger icon with a pulsing gold ring, name always drawn; the ring stays still with
  reduced motion or in low quality. **Every** open landmark tile highlights its landmark, also one
  opened by hand, in 2D, in 3D and on phones.
- **Mobile**: off, with no button, in the app's **phone layout** (at most 600 px wide or 500 px
  high).

## Clarifications

### Session 2026-12-16

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: When exactly is a landmark "visible"? → A: When it is on the near side of the globe, inside the
  map, at a height where landmark icons are drawn, and not under a panel, a button or the place where
  the tile itself opens. A landmark whose icon is hidden only because names collide counts as
  visible: its highlight is always drawn during its turn.
- Q: Does an automatic tile take keyboard focus? → A: No, and screen readers are not interrupted.
  Tiles opened by the visitor keep today's behaviour.
- Q: What if the visitor is reading or using an automatic tile? → A: While the pointer is over it or
  focus is inside it, the 10 seconds stand still.
- Q: What if the visitor taps the landmark whose automatic tile is open? → A: It becomes their own
  tile: it stays until they close it.
- Q: Is a landmark whose hand-opened tile was closed shown again right away? → A: No, the same skip
  applies to every landmark tile the visitor closes.
- Q: How long is the "short pause" after the visitor closes something? → A: 3 seconds.
- Q: Does a click on the empty map close an automatic tile? → A: Yes, like any tile, and it counts as
  closing it.
- Q: What about the sped-up preview? → A: It works at 1x and 60x. At 600x landmarks cross the view in
  about a second, so no automatic tiles open.
- Q: What if a dialog (guide, About) is open? → A: Nothing opens or changes until it is closed.
- Q: Where does an automatic tile open, as the usual place covers the compass? → A: At the top right,
  below the compass and clear of the info panel. A tile the visitor takes over stays where it is;
  tiles opened by hand keep today's place.
- Q: Does the text-only view change? → A: No: it has no map and no landmark tiles.
- Q: Why is 2D out of scope for automatic tiles (parity principle)? → A: The user asked for the 3D
  globe and confirmed it in the interview. The highlight is delivered in both views.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Learn about landmarks while watching the flight (Priority: P1)

A visitor follows Santa over the 3D globe. As he flies over Italy, the Colosseum's tile opens by
itself. Ten seconds later the tile shows the next landmark in view, and so on. Over the open ocean no
tile is shown.

**Why this priority**: It is the core of the request.

**Independent Test**: Follow the gift-bringer on the globe at a moment with several landmarks in
view; without any input, check that a tile opens, that it names a landmark in view and that it
changes to another one after 10 seconds. Repeat at a moment without landmarks: no tile.

**Acceptance Scenarios**:

1. **Given** the visitor follows on the 3D globe and one landmark is visible, **When** nothing else is
   open, **Then** its tile opens by itself and stays open while the landmark is visible.
2. **Given** several visible landmarks, **When** a tile has been open for 10 seconds, **Then** the
   tile shows the next landmark: one not shown yet, the nearest to the gift-bringer first.
3. **Given** all visible landmarks have been shown, **When** 10 seconds pass, **Then** the round goes
   on with the one shown longest ago.
4. **Given** an automatic tile is open, **When** its landmark leaves the view, **Then** the tile shows
   the next visible landmark at once, or closes when there is none.
5. **Given** no landmark is visible, **Then** no tile is shown.
6. **Given** the visitor is on the 2D map, is not following, or the gift-bringer is at home, **Then**
   no tile opens by itself, and an open automatic tile closes.

---

### User Story 2 - See which landmark the tile is about (Priority: P1)

While a landmark's tile is open, that landmark stands out on the globe: its icon is larger, a gold
ring pulses around it and its name is drawn.

**Why this priority**: The request says the landmark must be highlighted; without it, a tile that
opens by itself cannot be matched to a place.

**Independent Test**: Open any landmark's tile by hand and check that exactly that landmark is
highlighted at its place; close it and check that the highlight is gone.

**Acceptance Scenarios**:

1. **Given** a landmark's tile is open, **Then** exactly that landmark is highlighted, at its place on
   the map.
2. **Given** the tile changes to another landmark, **Then** the highlight moves with it.
3. **Given** the tile closes, **Then** the landmark looks as before.
4. **Given** the visitor prefers reduced motion, or the map runs in low quality, **Then** the ring is
   drawn but does not move.
5. **Given** a tile opened by hand on the 2D map or on a phone, **Then** the landmark is highlighted
   the same way.

---

### User Story 3 - Stay in control (Priority: P2)

The visitor turns automatic tiles off with one button and the choice is remembered. Tiles they open
themselves are never replaced, and a tile they close does not come straight back.

**Why this priority**: Content that opens by itself must be easy to stop and must not fight the
visitor.

**Independent Test**: Press the button and check that the automatic tile closes, none opens, and the
choice survives a reload. Turn it on, open a city's tile by hand and check that it stays.

**Acceptance Scenarios**:

1. **Given** automatic tiles are on, **When** the visitor presses the landmark button, **Then** an open
   automatic tile closes at once and none opens, also after a reload.
2. **Given** a first visit, **Then** the button shows the feature as on.
3. **Given** the visitor opened a city, stand, landmark or My location themselves, **When** 10 seconds
   and more pass, **Then** it stays open and no automatic tile replaces it.
4. **Given** the visitor closes it, **When** 3 seconds have passed, **Then** automatic tiles continue.
5. **Given** an automatic tile, **When** the visitor closes it with ×, Esc or a click on the empty map,
   **Then** that landmark is not shown again by itself until it has left the view and come back.
6. **Given** the pointer is over an automatic tile or focus is inside it, **Then** it does not change
   to another landmark because of the time.

---

### User Story 4 - Phones stay uncluttered (Priority: P2)

On a phone nothing opens by itself and there is no extra button.

**Why this priority**: Explicitly requested.

**Independent Test**: Use a phone-sized window at a moment with landmarks in view: no tile, no button.

**Acceptance Scenarios**:

1. **Given** the phone layout, **Then** no tile opens by itself and the landmark button is not shown.
2. **Given** an automatic tile is open on a desktop, **When** the window is made phone-sized, **Then**
   the tile closes.
3. **Given** the remembered choice, **When** the visitor uses a phone-sized window, **Then** the choice
   is not changed.

### Edge Cases

- A landmark at the very edge of the view: it must be a little inside the view before its tile opens,
  so a tile does not open and close in quick succession.
- Small desktop windows (from 601 px wide and 501 px high): an automatic tile must not cover the info
  panel, the compass or the buttons, above all the button that turns it off.
- The place data or the photos fail to load: no automatic tiles in the first case, tiles without a
  photo in the second; no error is shown.
- Switching between Santa and Ježíšek: works the same for both.
- The map has to rebuild itself (lost graphics context): an open tile's highlight comes back.
- Landmarks beyond the horizon never count as visible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While the visitor follows the gift-bringer on the 3D globe, he is travelling (flying or
  at a stop) and no tile or panel of the visitor's is open, the app MUST open the tile of a visible
  landmark by itself, within 1 second of it becoming visible.
- **FR-002**: A landmark MUST count as visible only when it is on the near side of the globe, inside
  the map, at a height where landmark icons are drawn, and not covered by a panel, a button or the
  tile's own place.
- **FR-003**: With more than one visible landmark, the tile MUST change every 10 seconds (within
  1 second): first to those not shown since they came into view, nearest to the gift-bringer first,
  then to the one shown longest ago.
- **FR-004**: When the shown landmark stops being visible, the tile MUST move to the next visible
  landmark, or close, within 1 second.
- **FR-005**: With no visible landmark, no automatic tile MUST be shown.
- **FR-006**: Whenever a landmark's tile is open, however it was opened, exactly that landmark MUST be
  highlighted on the map, in both views and all layouts: a larger icon, its name, and a pulsing gold
  ring. The ring MUST NOT move with reduced motion or in low quality.
- **FR-007**: A round icon button beside the sound and snowfall buttons MUST turn automatic tiles on
  and off; it MUST look crossed out and dimmed when off, name its state to assistive technology, and
  be shown only on the 3D globe outside the phone layout.
- **FR-008**: Automatic tiles MUST be on by default, also for earlier visitors, and the choice MUST be
  remembered in the browser.
- **FR-009**: Turning the feature off, leaving the 3D globe, ending "Follow", the end of the journey or
  entering the phone layout MUST close an open automatic tile within 1 second and MUST NOT close a
  tile the visitor opened.
- **FR-010**: An automatic tile MUST NOT replace or close anything the visitor opened. Automatic tiles
  MUST continue 3 seconds after the visitor closes it.
- **FR-011**: A landmark whose tile the visitor closed MUST NOT open by itself until it has left the
  view and come back (or the feature has been turned off and on).
- **FR-012**: Choosing the landmark of an open automatic tile on the map MUST make it the visitor's own
  tile.
- **FR-013**: An automatic tile MUST NOT take keyboard focus or move the camera, and MUST NOT interrupt
  a screen reader. Esc and × MUST close it.
- **FR-014**: The 10 seconds MUST stand still while the pointer is over the automatic tile or focus is
  inside it; nothing MUST open or change while a dialog (guide, About) is open, except that FR-009
  still closes the tile.
- **FR-015**: In the phone layout (at most 600 px wide or 500 px high) no tile MUST open by itself.
- **FR-016**: In a preview faster than 60x no tile MUST open by itself.
- **FR-017**: An automatic tile MUST NOT cover the info panel, the preview controls, the compass or any
  other button in any window outside the phone layout; where room is short its photo gets lower or is
  left out.
- **FR-018**: The how-to-use guide MUST explain the button where the feature is available.

### Key Entities

- **Automatic tile tour**: which landmark is shown and since when, which ones have been shown since
  they came into view, and which ones the visitor closed. Lives only while the page is open.
- **Landmark tile preference**: on or off, remembered in the browser with the other choices.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor who follows the gift-bringer over a region with landmarks sees a landmark tile
  within 1 second, without any input.
- **SC-002**: With several landmarks in view for a minute, each of up to five is shown at least once.
- **SC-003**: In 100 % of cases the highlighted landmark is the one named in the tile, and it is on
  screen while an automatic tile is open.
- **SC-004**: The feature can be turned off with one press, and stays off on the next visit.
- **SC-005**: No tile opened by the visitor is ever replaced by an automatic one.
- **SC-006**: The globe's smoothness does not get noticeably worse with the feature on: processor time
  per second of watching grows by at most 5 %.

## Assumptions

- "Mobile" means the phone layout the app already has; tablets in larger windows keep the feature.
- The existing landmark tile is reused as it is, apart from a lower photo in short windows.
- The 61 landmarks and their photos do not change.
- The photo of each automatic tile is fetched when the tile opens, as today; photos already fetched
  are reused by the browser.
