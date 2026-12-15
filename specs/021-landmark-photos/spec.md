# Feature Specification: Landmark Photos

**Feature Branch**: `021-landmark-photos`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "As a user, if I click on some location highlight, like for example on
Milford Sound on New Zealand, I want to see also a picture of the place within the description
panel. The pictures must be in public domain, allowing free use (at least for noncommercial
purposes)."

**Today (baseline)**: The map shows 61 famous landmarks (feature 020) as icons. Tapping one opens a
fact card with the landmark's name, its country and one short sentence about it. The card has no
picture.

**Decisions (2026-12-15, from the user's interview)**:

- **Scope**: only the **61 landmark fact cards** get a picture. Delivery stops, pit stops and
  regions stay as they are.
- **Licence**: **public domain or CC0 only**. No CC BY, CC BY-SA or non-commercial licences. A
  landmark with no suitable public-domain picture shows no picture.
- **Hosting**: the pictures **ship with the app** (small, web-sized copies). Nothing is loaded from
  a third-party site while the app runs.
- **Credit**: a short **caption under the picture** (author or source and "Public domain" / "CC0",
  linking to the source page), plus a **picture credits** section in About.
- **Layout**: a **banner on top** of the card, full card width, fixed **3:2** frame, the same size
  for every landmark.
- **No enlarge**: the picture is not tappable. The caption's source link leads to the original.
- **Fallback**: with no picture, or when it fails to load, the **picture area is hidden** and the
  card looks as it does today.
- **Look**: a **classic, recognisable daylight view** of each place, landscape, no people in focus.

## Clarifications

### Session 2026-12-15

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: Is the picture loaded with the app, or only when a card opens? → A: Only when a card opens
  (and at most once per visit), so first load of the app does not grow.
- Q: Does the card wait for the picture before showing? → A: No. The card opens at once with its
  text; the picture frame is reserved (so nothing jumps) and the picture appears when it arrives.
  If it fails, the frame is removed.
- Q: What does the caption say? → A: "Photo: <author> · <licence>" where author is the
  photographer's name or the publishing body (e.g. "NASA", "U.S. National Park Service") and
  licence is "Public domain" or "CC0". The whole caption links to the picture's source page and
  opens in a new tab.
- Q: Does the picture need alternative text? → A: Yes: a short description of what the picture
  shows, e.g. "Mitre Peak rising above the still waters of Milford Sound".
- Q: Does the text-only view change? → A: No, it has no landmark cards.
- Q: Which public-domain markings are accepted on Commons? → A: CC0, and public-domain marks that
  hold worldwide: released by the author (PD-self, PD-author), works of the U.S. federal
  government (PD-USGov and its agency variants, e.g. NASA, NPS, USFWS) and works whose author died
  over 100 years ago (PD-old-100 and similar). Files marked public domain only in some countries
  (e.g. "PD in the US only", "PD-Australia" alone) or with any non-PD tag next to the PD tag are
  rejected.
- Q: Where does the close button go when the picture is on top? → A: It stays in the card's top
  right corner, over the picture, on a round, semi-opaque background so it stays visible on any
  photo, with the same tap target size as today.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See what the landmark looks like (Priority: P1)

A visitor taps the Milford Sound icon on the map. The fact card opens with a photo of the fjord on
top, then the name, the country and the fact.

**Why this priority**: It is the whole request.

**Independent Test**: Open the fact card of any landmark that has a picture and check that a
picture is shown above the name in a 3:2 frame and that it has a meaningful text alternative.

**Acceptance Scenarios**:

1. **Given** a landmark with a picture, **When** the visitor taps its icon, **Then** the fact card
   shows the picture above the name, full card width, in a 3:2 frame.
2. **Given** the card is open, **When** the picture is still loading, **Then** the card's text is
   already readable and the frame keeps its size, so the text does not move when the picture
   arrives.
3. **Given** the visitor opens a different landmark, **When** the card updates, **Then** it shows
   that landmark's picture, never the previous one.
4. **Given** a screen reader, **When** the card opens, **Then** the picture is announced by its text
   alternative.

---

### User Story 2 - Know where the picture comes from (Priority: P2)

A visitor wants to know who took the photo and whether it may be reused. A caption under the photo
names the author and the licence and links to the source page. About lists every picture's credit.

**Why this priority**: The licence requirement makes provenance part of the feature, and the app
already credits its sounds and place names in About.

**Independent Test**: Open a card and check the caption text and link; open About and check that
every pictured landmark is listed with author, licence and source link.

**Acceptance Scenarios**:

1. **Given** an open card with a picture, **When** the visitor reads under the picture, **Then** a
   caption reads "Photo: <author> · Public domain" (or "· CC0") and links to the picture's source
   page in a new tab.
2. **Given** About is open, **When** the visitor reads the picture credits, **Then** each landmark
   with a picture is listed with its author, licence and source link.

---

### User Story 3 - No picture, no gap (Priority: P3)

For a landmark without a suitable public-domain picture, or when the picture cannot load (offline,
blocked), the card looks exactly as it did before this feature.

**Why this priority**: Graceful degradation; it should rarely be seen.

**Independent Test**: Open the card of a landmark with no picture, and a card whose picture is made
to fail, and check that no frame, broken-image icon or caption is shown.

**Acceptance Scenarios**:

1. **Given** a landmark with no picture, **When** its card opens, **Then** no picture frame and no
   caption are shown.
2. **Given** a landmark whose picture fails to load, **When** the failure happens, **Then** the
   frame and caption are removed and the text stays.

### Edge Cases

- The visitor closes the card while the picture is still loading: nothing is shown afterwards and
  no error appears.
- The visitor taps landmarks quickly one after another: each card shows only its own picture.
- A narrow phone (360 px wide): the picture fits the card's width and the card stays usable; the
  close button stays visible and tappable on top of or next to the picture.
- Dark map styles and the Jezisek mode: the card's look follows the existing card styling; the
  caption stays readable.
- The source picture is portrait or wider than 3:2: it is cropped to 3:2 around its subject when the
  web copy is made, never stretched.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each of the 61 landmarks MUST have either one picture record or be explicitly marked
  as having none; the goal is a picture for all 61.
- **FR-002**: Every picture MUST be in the public domain or released under CC0. Its record MUST hold
  the author (or publishing body), the licence ("Public domain" or "CC0"), the source page address
  and a text alternative.
- **FR-003**: The landmark fact card MUST show the landmark's picture, when it has one, as a banner
  above the name, full card width, in a fixed 3:2 frame.
- **FR-004**: The card MUST open with its text at once; the picture frame MUST be reserved before
  the picture arrives so the text does not move.
- **FR-005**: A picture MUST be fetched only when its card is opened, and only from the app's own
  site.
- **FR-006**: When a landmark has no picture, or its picture fails to load, the card MUST show no
  picture frame, no broken-image sign and no caption.
- **FR-007**: Under the picture the card MUST show the caption "Photo: <author> · <licence>",
  linking to the source page and opening it in a new tab.
- **FR-008**: The picture MUST carry its text alternative.
- **FR-009**: About MUST list, for every landmark with a picture, the landmark's name, author,
  licence and source link.
- **FR-010**: The picture MUST not be interactive (no enlarge, no tap action) and MUST not change
  how the card opens, closes or affects "Follow".
- **FR-011**: Each shipped picture MUST be at most 80 KB, and all pictures together at most 4 MB.
- **FR-012**: A check run with the project's tests MUST fail if a landmark lacks both a picture
  record and an explicit "no picture" mark, if a picture record names a missing file, a licence
  other than public domain or CC0, or lacks author, source or text alternative.
- **FR-013**: Only CC0 or worldwide public-domain marks (released by the author, U.S. federal
  government works, author dead over 100 years) MUST be accepted; country-limited public-domain
  marks MUST be rejected.
- **FR-014**: The close button MUST stay visible and tappable on top of the picture, with the same
  tap target size as today.

### Key Entities

- **Landmark picture**: belongs to one landmark; the shipped image file, author, licence (Public
  domain or CC0), source page address, text alternative.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 55 of the 61 landmarks show a picture in their fact card.
- **SC-002**: 100 % of shipped pictures are public domain or CC0, each traceable to a source page
  that states that licence.
- **SC-003**: The app's first load does not grow by more than 5 KB (pictures load only on demand).
- **SC-004**: On a typical connection, a card's picture is visible within 1 second of opening the
  card; the card's text is visible immediately.
- **SC-005**: The card's text does not move when the picture appears (no layout shift).

## Assumptions

- Wikimedia Commons, NASA, the U.S. National Park Service and similar public-domain collections are
  the sources; the licence is checked against each file's source page when the picture is chosen.
- Public domain covers works whose copyright expired, works of U.S. federal agencies and works
  released by their authors; CC0 is treated the same.
- Files public domain only in some countries are not used (FR-013).
- Pictures are reviewed once when chosen; they do not change while the app runs.
- The existing card size grows by the picture's height; existing layout checks are adjusted where
  the larger card covers their test spot.
