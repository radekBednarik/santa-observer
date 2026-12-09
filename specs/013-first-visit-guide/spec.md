# Feature Specification: First-Visit Guide – How to Use Santa Observer

**Feature Branch**: `013-first-visit-guide`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "New feature: When visitor visits the application for the fist time, modal pops up with guide/explanation about how to use the application. The guide must be concise, but do not omit any functionality that user can interact with. After user dismisses the modal, the state will be stored in local storage and it will not pop up again, unless user explicitly opens it up. You will implement this all on your own, use speckit skills, including analyze and converget. After implementation is done, you will open PR, wait for CI to pass, merge and delete the branch. You can grill me now, after that you are on your onw"

**Today (baseline)**: A visitor lands on the map (or globe) with many controls and no explanation
of them, apart from an About dialog that covers credits and privacy. Several things can only be
discovered by trying: camera gestures on the globe, orbiting around Santa while following,
clicking a stop for its details, the My location search, the preview and its speeds, the
gift-bringer switch, the sound and snowfall switches.

**Decisions (2026-12-09, from the user)**:

- **Reopen**: a dedicated **"How to use"** button next to About opens the guide again at any time.
- **Shape**: a **step-by-step guide**: a few short pages with Back / Next, a page indicator and a
  way to close it on every page.
- **Adaptive text**: the guide adapts to
  - the chosen **gift-bringer** (names Santa or Ježíšek and uses the current theme),
  - the visitor's **input type** (touch gestures on touch-first devices, mouse and keyboard
    otherwise; the primary pointer decides, so a touchscreen laptop gets mouse wording),
  - the **journey phase**: only controls usable right now are described; reopening in another
    phase shows the matching set.
- **Timing**: on a first visit the guide opens **once the app has loaded** (the controls it
  describes are on screen behind it), never over the loading or error screens.
- **Dismissal**: **any** way of closing it (the × Close guide button, Esc, Done) counts as seen and is
  remembered in the browser.
- **Versioning**: what is remembered is the **guide version** seen; a future release that bumps the
  version shows the guide once more to everyone.

## Clarifications

### Session 2026-12-09

The user asked for no further questions after the interview. These were resolved with the
recommended option and recorded here.

- Q: Which page does the guide open on when reopened? → A: Always the first page.
- Q: What if the browser cannot remember anything (storage blocked or full)? → A: The guide still
  opens on a first visit and closes normally; as nothing can be remembered, it may open again on
  the next visit. The app never fails because of it.
- Q: What if the phase changes while the guide is open (for example Santa sets off)? → A: The
  page list follows the new phase; the visitor stays on the same page if it still exists, else on
  the nearest one. Nothing closes on its own.
- Q: Does closing the guide count as the "first tap" that lets the bells play? → A: Yes, like any
  other press; nothing special is done for it.
- Q: Does the guide show in the text-only view (no map possible)? → A: Yes, with only the
  controls that view has (no map, camera, follow or view switches).
- Q: Is the guide translated? → A: No. The app is in English; the guide is in English too.
- Q: Does the guide change the remembered view settings or the first-visit defaults? → A: No.
  It only adds its own remembered "seen" version.
- Q: What control closes the guide before the last page? → A: A "×" button with the accessible
  name "Close guide" in the corner of every page; there is no separate Skip button. The last page
  also has Done.
- Q: How does the "How to use" button fit on narrow phones? → A: On phone-sized screens it is a
  round "?" button (accessible name "How to use"), the same height as the other pills; on larger
  screens it reads "How to use".
- Q: When exactly does the automatic opening happen? → A: As soon as the ready app has decided
  between the map and the text-only view (not waiting for map tiles), so the guide is up within
  a moment of the controls appearing.

## User Scenarios & Testing _(mandatory)_

### User Story 1 – A first visit opens a short guide (Priority: P1)

A visitor opens the app for the first time. Once the map and Santa are ready, a guide opens on
top, explaining in a few short pages everything they can do. They read it (or skip it) and
close it; the app is then fully usable.

**Why this priority**: This is the feature: newcomers learn every control in under a minute
instead of discovering them by chance.

**Independent Test**: Open the app with nothing saved; the guide opens after loading, its pages
can be stepped through with Next and Back, and Done closes it.

**Acceptance Scenarios**:

1. **Given** a visitor with nothing saved, **When** the app finishes loading, **Then** the guide
   opens on its first page, with keyboard focus inside it and the app behind it not usable until
   it is closed.
2. **Given** the guide is open, **When** the visitor presses Next and Back, **Then** the pages
   change in order and a page indicator shows "page N of M"; Back is not offered on the first
   page and the last page offers Done instead of Next.
3. **Given** the guide is open on any page, **When** the visitor closes it in any way (× Close
   guide, Esc, Done), **Then** it closes and the app is usable.
4. **Given** the app is still loading or showing a load error, **Then** the guide does not open.

---

### User Story 2 – Closed once, never pops up again (Priority: P1)

After closing the guide once, the visitor is never interrupted by it again, on reloads or later
visits, unless a new version of the guide is released.

**Why this priority**: The user explicitly wants the guide remembered; an automatic modal on
every visit would be a nuisance.

**Independent Test**: Close the guide, reload; it does not open. Clear the remembered version (or
save an older one); it opens again.

**Acceptance Scenarios**:

1. **Given** the visitor closed the guide, **When** they reload or come back later, **Then** the
   guide does not open by itself.
2. **Given** the visitor closed an older guide version, **When** the app ships a newer guide
   version, **Then** the guide opens once on the next visit.
3. **Given** the browser cannot remember anything, **When** the visitor opens the app, **Then**
   the guide opens and closes normally and the app works as usual.

---

### User Story 3 – Reopen the guide on demand (Priority: P1)

A returning visitor wants a reminder of how to orbit the globe. They press "How to use" next
to About and the guide opens on its first page.

**Why this priority**: The user requires the guide to be reachable again after dismissal.

**Independent Test**: With the guide already seen, press "How to use": the guide opens on page 1;
closing it leaves the "seen" state unchanged.

**Acceptance Scenarios**:

1. **Given** any visitor on the map or the text-only view, **Then** a "How to use" button is
   visible next to About.
2. **Given** the visitor presses "How to use", **Then** the guide opens on its first page, and on
   closing focus returns to the "How to use" button.

---

### User Story 4 – Complete but concise content, fitted to the visitor (Priority: P1)

The guide covers every interactive thing the app offers in the visitor's current situation, in
short plain sentences, naming the chosen gift-bringer and using the gestures of their device.

**Why this priority**: The user's requirement: "concise, but do not omit any functionality".

**Independent Test**: Open the guide in each situation (touch and mouse, Santa and Ježíšek, before
departure, live, after the return, in preview, text-only view) and check every control listed in
FR-010 for that situation is described, and nothing that is not usable is.

**Acceptance Scenarios**:

1. **Given** Ježíšek is chosen, **Then** the guide names Ježíšek (never Santa) wherever it names
   the gift-bringer and shows in the Ježíšek theme.
2. **Given** a touch-first device, **Then** camera and map help uses taps, drags, pinches and two
   fingers; **given** a mouse device, it uses clicks, drags, the wheel, right-drag, Ctrl-drag and
   the keyboard keys.
3. **Given** the live journey, **Then** the guide does not mention the preview; **given** before
   departure or after the return, **Then** it explains Watch preview; **given** a running
   preview, **Then** it explains the preview speeds, Pause, Restart and Exit preview.
4. **Given** the text-only view, **Then** the guide does not mention map gestures, the view and
   map switches, follow, Behind, the compass or clicking stops.

---

### Edge Cases

- The visitor is in a running preview on a first visit: impossible (preview needs a press), but
  on reopening during a preview the preview pages are shown.
- The phase changes while the guide is open: pages follow the new phase (see Clarifications).
- A phone in portrait at 360 px wide: the "How to use" button must fit next to My location and
  About without pushing other controls off screen (a compact form is acceptable, as long as its
  accessible name is "How to use").
- A visitor who prefers reduced motion: the guide opens and changes pages without animation.
- The globe is not available on the device (3D refused): the 3D-only items (Behind, compass,
  globe gestures) are left out.
- Audio is not supported: the sound item is left out.
- The remembered value is unreadable or from the future: unreadable counts as not seen; a newer
  version than the app knows counts as seen.
- Two tabs open at once on a first visit: each may show the guide; closing either remembers it.

## Requirements _(mandatory)_

### Functional Requirements

**Opening and closing**

- **FR-001**: On a visit where the remembered guide version is missing, unreadable or older than
  the current guide version, the guide MUST open automatically once, as soon as the loaded app has
  decided between the map and the text-only view (without waiting for map tiles), and never over
  the loading or error screens.
- **FR-002**: The guide MUST be a modal dialog: focus moves into it when it opens, stays inside
  it while open, and the app behind it cannot be used until it closes.
- **FR-003**: Every page MUST offer a "×" button named "Close guide". Esc MUST close the guide.
  The last page MUST offer "Done". There is no separate Skip button.
- **FR-004**: Closing the guide in any way MUST remember the current guide version in the
  browser, so it does not open automatically again (FR-001). Closing a guide opened on demand
  MUST remember it the same way.
- **FR-005**: A "How to use" button MUST be shown next to About wherever About is shown (map view
  and text-only view); on phone-sized screens it MAY be a round "?" button whose accessible name
  is still "How to use". It MUST open the guide on its first page. On closing, focus MUST return to
  that button.
- **FR-006**: If the browser cannot store or read the remembered value, the guide MUST behave as
  if never seen, and its failure MUST NOT affect the rest of the app.

**Pages and navigation**

- **FR-007**: The guide MUST be split into short pages (each fits a phone screen without
  scrolling in the common case) with Next and Back buttons and a visible "N of M" indicator.
  Back MUST NOT be offered on the first page; the last page MUST offer Done instead of Next.
- **FR-008**: Each page MUST have a heading, which is the dialog's accessible name while that page
  is shown; changing page MUST move focus to the new page's heading so screen readers announce
  it.
- **FR-009**: Pages that would have no items in the current situation MUST be left out, and the
  indicator MUST count only the pages shown.

**Content** (only items usable in the current situation are shown, FR-011)

- **FR-010**: The guide MUST describe every interactive feature, grouped into pages:
  1. **Welcome**: what the app shows for the chosen gift-bringer; the panel for the current phase
     (countdown before departure, live journey details, the summary after the return); Watch
     preview (before departure and after the return only).
  2. **Moving the map**: pan, zoom (and double-click / double-tap zoom), switching between the
     2D map and the 3D globe, turning and tilting the globe, the compass that brings north back
     up (globe only), clicking or tapping a stop for its details and closing them (× or Esc).
  3. **Following**: Follow {name} keeps the gift-bringer in view (moving the 2D map stops
     following), orbiting around him on the globe while following (drag, arrow keys),
     Behind {name} turning the globe with his direction of travel (globe only; a hand turn
     stops it).
  4. **Your stop**: My location: search a city (arrow keys and Enter, or tap a result), Use my
     location (nearest stop, worked out on the device), the arrival time and distance shown, Clear.
  5. **Settings**: night map or satellite imagery; the gift-bringer choice (Santa or Ježíšek, what
     changes); sound on or off (plays while he is out, after the first tap or key press, louder
     when the camera is closer); snowfall on or off; dismissing notices (×); About (credits and
     privacy); "How to use" to see this guide again; that these choices are remembered.
  6. **Preview** (only during a running preview): the speeds 1x, 60x and 600x, Pause / Resume,
     Restart and Exit preview, and that the real departure ends a preview.
- **FR-011**: The guide MUST leave out items not usable in the current situation:
  - live journey: Watch preview and the Preview page;
  - before departure / after the return without a running preview: the Preview page;
  - text-only view: the Moving the map and Following pages, the view and map switches, stop
    clicks;
  - globe not available: globe-only items (turn and tilt, compass, orbit, Behind);
  - audio not supported: the sound item.
- **FR-012**: Camera and map help MUST use touch wording (tap, drag with one finger, pinch,
  twist or drag with two fingers, double-tap) when the device's primary pointer is coarse, and
  mouse and keyboard wording (click, drag, wheel, right-drag or Ctrl-drag, Shift + arrow keys,
  arrow keys, double-click) otherwise.
- **FR-013**: Wherever the guide names the gift-bringer it MUST use the chosen one's name
  ("Santa" or "Ježíšek"), and its look MUST follow the current theme.
- **FR-014**: The text MUST be concise: one short sentence or fragment per item, no page with
  more than 7 items.
- **FR-015**: If the situation changes while the guide is open, the content MUST follow it
  without closing the guide (see Clarifications).

**Other**

- **FR-016**: The guide MUST respect reduced-motion preferences (no animated transitions then).
- **FR-017**: The guide MUST NOT change any other remembered setting or the first-visit defaults.

### Key Entities

- **Guide state (remembered)**: the guide version the visitor has seen (a whole number). Stored in
  the browser only, separate from view settings; never sent anywhere.
- **Guide situation**: gift-bringer, input type (touch or mouse), journey phase, mode (live or
  preview), view availability (map or text-only, globe available), audio availability. Decides
  which pages and items show.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of first visits (nothing remembered) show the guide once after loading; 0% of
  later visits with the current version remembered show it automatically.
- **SC-002**: Every interactive feature in FR-010 appears in the guide in at least one situation,
  and each situation's guide lists every feature usable in it (checked against the feature list).
- **SC-003**: A visitor can read the whole guide in under 60 seconds: at most 6 pages and at most
  7 items per page.
- **SC-004**: The guide is fully operable with the keyboard alone and with a screen reader (page
  headings announced, focus trapped, focus returned).
- **SC-005**: The guide opens and closes without visible slowdown of the animated map (no frame
  drop noticeable on a mid-range phone).

## Assumptions

- The guide only explains; it does not highlight or point at the controls on screen.
- "Touch-first" is decided by the primary pointer being coarse; hybrid devices with a fine
  primary pointer get mouse wording.
- The current guide version starts at 1.
- Reduced motion has no switch in the app, so the guide mentions it only as a note where snow and
  lights are described, if at all.
- Load-error screens keep their "Try again" button only; they are not covered by the guide.
- The map attribution's info toggle is part of the map library and is not covered.
