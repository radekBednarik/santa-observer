# Feature Specification: Santa Comes Back After the Browser Resets the Map's Graphics

**Feature Branch**: `010-webgl-context-restore`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "now fix the WebGL context loss as a follow-up" (follow-up named in
specs/009-fix-tab-return-freeze: the browser can discard the map's drawing resources, typically
while the tab is in the background, and the app does not recover).

**Today (baseline, reproduced in Chromium)**: Browsers may take the map's graphics away (for
example to free memory for other tabs, after a GPU reset or on low-memory phones) and give them
back later. The map engine already rebuilds the map itself when that happens: basemap, path, stops
and Santa's flat picture come back. But:

- The 3D sleigh team is not rebuilt, while the app still believes it is shown. On the globe, the
  flat picture stays hidden too, so **Santa disappears completely** (his last 3D pose, frozen, is
  gone with the old graphics) until the page is reloaded.
- Stops lose their "visited" and "next" highlighting until they change again.
- While the graphics are gone, every frame tries to update the map and fails, and the failure is
  reported as an error.

specs/003 already promised: "The device or browser loses its drawing context and restores it: the
model or the fallback picture comes back with the map." This feature delivers that promise.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The 3D sleigh team comes back (Priority: P1)

A visitor watches Santa on the 3D globe. While the tab is in the background, the browser takes the
map's graphics away and later gives them back. When the visitor looks again, the map shows the 3D
sleigh team at Santa's current position, animated as before, without reloading the page.

**Why this priority**: Today Santa vanishes from the globe until a reload: the app's core promise
(see where Santa is) is broken.

**Independent Test**: Open the globe, wait for the 3D team, make the browser lose and restore the
map's graphics, and check that the 3D team is shown and animated again and the flat picture is
hidden again.

**Acceptance Scenarios**:

1. **Given** the 3D team is shown on the globe, **When** the map's graphics are lost and then
   restored, **Then** the 3D team is shown again at Santa's position, animated in full quality.
2. **Given** the graphics were restored, **When** the new 3D team is still loading, **Then** the
   flat picture is shown meanwhile, so exactly one Santa is visible as soon as the map draws.
3. **Given** the 3D team cannot be rebuilt after the restore (it fails to load), **Then** the flat
   picture is shown for the rest of the visit, as with any model failure today.
4. **Given** the visitor watches the 2D map, **When** the graphics are lost and restored, **Then**
   Santa's flat picture keeps showing, and switching to 3D later shows the 3D team.

---

### User Story 2 - The rest of the map is as before (Priority: P2)

After the graphics come back, everything the visitor had set up is as it was: the view (2D or
globe), the basemap (night map or satellite), the travelled path, the visited and next stop
highlighting, the "My location" highlight, following Santa, and the camera controls.

**Why this priority**: The map engine restores most of the map by itself, but the stop highlighting
and anything the app adds on top must be put back, or the map is subtly wrong.

**Independent Test**: With a selected "My location" stop and visited stops, lose and restore the
graphics, then check the view, basemap, stop highlighting and following are unchanged.

**Acceptance Scenarios**:

1. **Given** stops have been visited and a next stop is marked, **When** the graphics are restored,
   **Then** visited and next stops are highlighted again within one frame of the map being ready.
2. **Given** the visitor chose satellite imagery on the globe with following on, **When** the
   graphics are restored, **Then** the globe, the imagery and following continue as before, and
   the camera is not reset.
3. **Given** the graphics are gone, **When** frames run, **Then** no errors are reported for map
   updates; updates resume once the map is back.

---

### Edge Cases

- Graphics are lost and restored several times in one visit: each restore brings everything back.
- Graphics are lost while the 3D team is still loading: the late-arriving team is discarded and a
  new one is built after the restore.
- The visitor switches between 2D and 3D while the graphics are gone: after the restore, the view
  they chose last is shown.
- The map engine also rebuilds the map when its background workers restart; that path reports the
  same loss and restore and is handled the same way.
- The graphics are lost and never given back (the browser gives up): out of scope; the map cannot
  draw and the info panel keeps working as today.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the map's graphics are restored, the app MUST rebuild the 3D sleigh team if the
  globe is shown (or as soon as the globe is next shown), exactly as on first display: flat picture
  while loading, 3D team once ready, flat picture for good if it fails to load.
- **FR-002**: Losing the graphics MUST NOT by itself count as a model failure: a team that was
  working before the loss MUST come back after the restore.
- **FR-003**: Exactly one Santa MUST be visible whenever the map draws (specs/003 FR-006), also
  right after a restore.
- **FR-004**: After a restore, the app MUST re-apply everything it adds to the map: stop
  highlighting (visited, next), the "My location" highlight, the travelled path, the view and its
  quality settings, the basemap, and the camera controls; following continues; the camera position
  MUST NOT be reset by the restore.
- **FR-005**: While the graphics are gone, the app MUST NOT attempt map updates (and so MUST NOT
  report map-update errors); the journey clock, info panel and sound keep running.
- **FR-006**: The behaviour MUST be the same whether the loss happens in 2D or 3D, and for repeated
  losses in one visit.
- **FR-007**: The page MUST keep exposing the model state for automated tests (which Santa is
  shown, whether the 3D team is drawn and animated), and these MUST reflect the state after a loss
  and after a restore.

### Key Entities

- **Map graphics state**: available or lost. Lost from the moment the browser takes the graphics
  away until the map engine has rebuilt the map after giving them back.
- **3D team presentation** (specs/003): idle, loading, ready, failed. A loss returns idle, loading
  or ready to idle (a new team is built after the restore); failed stays failed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of test runs that lose and restore the graphics on the globe, the 3D team is
  shown and animated again afterwards, with no reload.
- **SC-002**: In 100% of those runs, visited and next stop highlighting is back after the restore.
- **SC-003**: No map-update errors are reported between a loss and the following restore.
- **SC-004**: Visitors never need to reload the page to see Santa again after the browser resets
  the map's graphics.

## Assumptions

- The browser gives the graphics back after a loss (the map engine asks for that). If it never
  does, nothing can be drawn; showing a notice for that case is out of scope.
- The map engine rebuilds its own style (basemap, path and stop layers and their data, Santa's
  flat picture) after a restore; the app only rebuilds what the engine cannot (the 3D team) and
  re-applies its own per-feature state and settings.
- Loss and restore can be simulated in tests through the browser's standard way of forcing a
  graphics loss, which goes through the same code path as a real loss.
