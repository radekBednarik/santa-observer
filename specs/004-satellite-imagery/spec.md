# Feature Specification: Satellite Imagery Basemap

**Feature Branch**: `004-satellite-imagery`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "As a user, when observing santa on globe, I want the globe to have option to switch and use satellite imagery. Inspirational example may be Google Earth. But the solution must be opensource and free, or at least free - no payment, setup accounts for some services, etc. If it is not possible, just stop a tell me."

**Feasibility**: Possible. Free satellite imagery that needs no payment, account or key exists
and is licensed for self-hosted, non-commercial use with attribution (checked 2026-12-06: the
chosen source answered without any key and allows use from any web page).

**Decisions (2026-12-06, from the user)**:

- Default imagery: the Sentinel-2 cloudless global mosaic published by EOX (open data, free for
  non-commercial use with attribution, no account or key; about 10 m per pixel, so sharp down to
  city level and soft at street level). The imagery source stays swappable by the operator
  through configuration (Constitution, Map data).
- The option applies to both the 2D map and the 3D globe (Constitution II parity): one basemap
  choice, kept when switching views.
- In satellite mode, country borders and country and city labels are drawn on top of the imagery
  (a "hybrid" look, as in Google Earth), plus Santa, his route and the stops exactly as today.
- The night map stays the default for first-time visitors. The visitor's basemap choice is
  remembered on their device, like the view and follow choices.

## Clarifications

### Session 2026-12-06

- Q: When should the "satellite imagery unavailable" notice appear: on the first failed imagery
  tile, or only when no imagery loads at all? → A: On the first imagery tile that fails to load
  while satellite mode is on, at most once per visit (auto-resolved (user away), recommended
  option).
- Q: What colour is the plain background under the satellite imagery while it loads or where it
  fails? → A: The night map's existing dark land colour, so loading or failed areas never flash
  white (auto-resolved (user away), recommended option).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Visitor switches the globe to satellite imagery (Priority: P1)

A visitor watching Santa on the 3D globe wants the Earth to look real, like in Google Earth. They
find a basemap switch next to the view controls, choose "Satellite", and the globe's surface
changes from the dark night map to real satellite imagery of the Earth. Santa, his route, the
stops and the info panel stay exactly where they were; following Santa, time and zoom are not
interrupted. Country borders and names remain readable on top of the imagery. Choosing "Night
map" brings the familiar dark map back.

**Why this priority**: This is the feature the visitor asked for.

**Independent Test**: Open the 3D globe, choose Satellite, and confirm the surface shows
satellite imagery while Santa, the route and stops are unchanged and following continues;
choose Night map and confirm the dark map returns.

**Acceptance Scenarios**:

1. **Given** the 3D globe on the night map, **When** the visitor chooses Satellite, **Then** the
   Earth's surface shows satellite imagery within a few seconds, and Santa, the route, the stops
   and any open panel stay as they were.
2. **Given** the 3D globe in satellite mode while following Santa, **When** time passes,
   **Then** Santa keeps moving and the camera keeps following him, exactly as on the night map.
3. **Given** satellite mode, **When** the visitor looks at the globe, **Then** country borders
   and country names (and city names when zoomed in) are drawn over the imagery and stay legible.
4. **Given** satellite mode, **When** the visitor chooses Night map, **Then** the dark night map
   returns and nothing else changes.
5. **Given** either basemap, **When** the visitor reads the map attribution, **Then** it credits
   the providers of the basemap on screen (for satellite: the imagery provider and the Copernicus
   Sentinel data, plus the label and border data provider).

---

### User Story 2 - Same choice in the 2D map, remembered next visit (Priority: P2)

A visitor who picked Satellite switches to the 2D map: it also shows satellite imagery. When
they come back later on the same device, the app opens with the basemap they last chose.

**Why this priority**: Keeps the two views consistent (Constitution II) and saves the visitor
from re-selecting every visit. The P1 story already delivers the core value without it.

**Independent Test**: Choose Satellite, switch to 2D and back, then reload the page; the basemap
stays Satellite throughout.

**Acceptance Scenarios**:

1. **Given** satellite mode in the 3D globe, **When** the visitor switches to the 2D map,
   **Then** the 2D map also shows satellite imagery, and switching back keeps it.
2. **Given** the visitor chose Satellite earlier on this device, **When** they open the app
   again, **Then** it starts in satellite mode.
3. **Given** a first-time visitor (no saved choice), **When** the app opens, **Then** it shows
   the night map.
4. **Given** the device cannot store preferences (for example private browsing with storage
   blocked), **When** the visitor switches basemap, **Then** the switch still works for the
   current visit and no error is shown.

---

### User Story 3 - Graceful behaviour when imagery cannot load (Priority: P3)

The imagery comes from a free public service on the internet. If it is slow or unreachable, the
visitor still sees Santa, his route and the stops, and is told the satellite imagery is not
available, so they can switch back to the night map.

**Why this priority**: Rare, but a blank or broken globe would look like the app is broken.

**Independent Test**: Block the imagery service, choose Satellite, and confirm Santa, route,
stops and labels still show and a notice explains the imagery could not load.

**Acceptance Scenarios**:

1. **Given** the imagery service is unreachable, **When** the visitor chooses Satellite,
   **Then** Santa, the route, the stops, borders and labels still show over a plain background,
   and a dismissible notice says the satellite imagery could not be loaded and suggests the
   night map.
2. **Given** the imagery service fails on some tiles only, **When** the visitor pans or zooms,
   **Then** the missing areas show a plain background and the app keeps working; the notice is
   shown at most once per visit, not once per failed tile.

---

### Edge Cases

- Zooming in past the imagery's finest detail (about city level): the imagery is shown enlarged
  (softer), never replaced by blank tiles.
- Polar regions: the imagery covers the same latitudes as the night map; beyond them the globe
  shows the same plain background colour as today.
- Switching basemap many times quickly: the last choice wins; no duplicated or stale layers.
- Switching basemap while a stop is selected, the My location panel is open, a preview is
  running, or the 3D sleigh model is shown: all of these stay as they were.
- The 3D globe is unavailable on the device (fallback to 2D): the basemap switch still works on
  the 2D map.
- No map can be rendered at all (status view): the basemap switch is not shown, since there is
  no map to change.
- Low-quality mode (reduced motion or slow device): satellite mode still works; it adds no
  animation.
- The operator configures a different imagery source: the switch uses it, and its attribution
  is shown instead of the default's.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The app MUST offer the visitor a choice between two basemaps: "Night map" (today's
  dark map) and "Satellite" (satellite imagery of the Earth).
- **FR-002**: The basemap choice MUST be reachable in one click or tap from the map screen in
  both the 2D map and the 3D globe, and MUST show which basemap is active, including to
  screen-reader users.
- **FR-003**: The basemap choice MUST apply to both the 2D map and the 3D globe and MUST be
  kept when switching between them.
- **FR-004**: Changing the basemap MUST NOT change Santa's shown position, the route, the stops,
  the selected stop, open panels, follow mode, the camera position and zoom, the current mode
  (live or preview), or the 3D sleigh model.
- **FR-005**: In satellite mode the map MUST draw country borders and country names over the
  imagery, and city names when zoomed in, styled to stay legible over both dark and bright
  imagery.
- **FR-006**: Santa, his route and the stops MUST be drawn above the imagery and the labels, and
  MUST stay legible on satellite imagery.
- **FR-007**: The night map MUST be the default for a visitor with no saved choice.
- **FR-008**: The visitor's basemap choice MUST be saved on their device and restored on their
  next visit; if saving or reading fails, the app MUST fall back to the night map without
  showing an error.
- **FR-009**: The default satellite imagery MUST be free to use without payment, account,
  registration or key, and licensed for self-hosted, non-commercial use with attribution.
- **FR-010**: The map MUST show attribution for the active basemap: in satellite mode the
  imagery provider and its data source, and the provider of the borders and labels.
- **FR-011**: The operator MUST be able to replace the satellite imagery source and its
  attribution through configuration without rebuilding the app; a missing or invalid value MUST
  fall back to the default source.
- **FR-012**: If satellite imagery cannot be loaded, the app MUST keep showing Santa, the route,
  the stops, borders and labels over a plain background, and MUST show a dismissible notice
  explaining that satellite imagery is unavailable and that the night map can be used. The notice
  appears when the first imagery tile fails to load while satellite mode is on, at most once per
  visit.
- **FR-016**: Where satellite imagery is not (yet) shown, the background MUST be the night map's
  dark land colour, never white or transparent.
- **FR-013**: Zooming in beyond the imagery's finest detail MUST show the finest available
  imagery enlarged rather than blank areas.
- **FR-014**: When no map can be rendered (status view), the basemap choice MUST NOT be shown.
- **FR-015**: The deployed app's security policy MUST allow the configured imagery source and
  no other new origin.

### Key Entities

- **Basemap choice**: which background the visitor wants: Night map or Satellite. Saved with the
  visitor's other device-local view preferences; unknown or missing values mean Night map.
- **Imagery source**: the operator-configurable address of the satellite imagery and its
  attribution text, with a free, key-less default.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A visitor can switch from the night map to satellite imagery (or back) in a single
  click or tap, from both views.
- **SC-002**: On a typical home broadband connection, the whole-globe satellite view is filled
  with imagery within 3 seconds of choosing Satellite.
- **SC-003**: Switching basemap leaves Santa's position, follow mode, camera, selected stop and
  open panels unchanged in 100% of tested switches.
- **SC-004**: The basemap choice is restored on 100% of reloads on the same device when storage
  is available.
- **SC-005**: The feature adds no paid service, account, key or secret: the app runs with
  satellite imagery from a clean `docker compose up` with no extra setup.
- **SC-006**: Santa's animation stays smooth in satellite mode: at least 60 frames per second on
  a recent laptop and at least 30 on a mid-range phone, in both views.
- **SC-007**: When the imagery service is unreachable, the visitor still sees Santa, the route
  and the stops, and gets exactly one notice per visit.

## Assumptions

- The default imagery (Sentinel-2 cloudless by EOX) is used under its non-commercial licence,
  which fits this hobby, self-hosted project; the operator may swap it for another source if
  their use differs.
- Imagery at about 10 m per pixel is acceptable: the feature aims at a realistic Earth from space
  down to city level, not Google Earth's street-level detail, 3D buildings or terrain.
- No 3D terrain, buildings, night lights, clouds or day/night shading are part of this feature.
- Borders and labels in satellite mode come from the same free map data the night map already
  uses, so no new data provider is needed for them.
- The imagery is loaded from the public service by the visitor's browser; the project does not
  host or cache imagery itself.
- The basemap switch is a small control placed with the existing view controls; its exact look
  follows the app's existing control style.
