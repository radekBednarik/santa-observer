# Feature Specification: Funny Encounters on the Way

**Feature Branch**: `024-funny-encounters`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "As a user, I want to see the gift bringer have a random, funny
encounters. These will happen in "random", but each of these must happen at least once. My idea for
random encounters are: 1) Fighter jets intercepting the giver, to give him an honorary escort 2) UFO
encounter. 3) Encounter a gift giver from parallel dimension. A few more ideas from you would be
appreciated."

**Today (baseline)**: Between delivery stops the gift-bringer flies, drops gifts over land and, about
every two hours, takes a refreshment (a pit stop at a stand or an air drop from a helper, specs/016).
Nothing else happens in the sky around him.

**Decisions (2026-12-21, from the user's interview)**:

- **Seven kinds of encounter**:
  1. **Fighter jet escort**: a small flight of jets intercepts the gift-bringer and escorts him
     in formation as an honour guard, then peels off.
  2. **UFO**: a flying saucer drops in, hovers beside him, beams a light at him and zips away.
  3. **Parallel-dimension gift-bringer**: a shimmering portal opens and the **other** gift-bringer
     (Ježíšek for Santa, Santa for Ježíšek) flies alongside as a ghostly copy, they wave, the
     portal closes.
  4. **Stork rival courier**: a stork carrying a baby bundle flies alongside: two delivery
     services, a nod of professional respect.
  5. **Space station wave**: the space station passes high overhead and its crew flash a
     greeting; the gift-bringer waves back.
  6. **Geese formation**: a V of migrating geese tags along and the team joins the V for a while.
  7. **Lost party balloons**: a bunch of escaped party balloons drifts by and the gift-bringer
     catches one (for a lucky child).
- **"Random", but fixed**: the encounters are **fixed, versioned journey data** generated once by
  seeded rules: they look random, are **identical for every viewer**, and **every kind happens at
  least once**.
- **Frequency**: **about every 2 hours** of the journey (roughly 12 in total), never at the same
  time as a refreshment or a delivery stop.
- **Placement**: **themed where it fits** (e.g. the UFO over a desert, geese and stork over land);
  kinds without a theme may happen anywhere in flight between stops.
- **Ježíšek**: gets the **same kinds**, adapted, on his own schedule (the jets escort his cloud,
  the parallel-dimension visitor is Santa).
- **Look**: **small animated 3D figures next to the gift-bringer** on the globe and an **icon next
  to the gift-bringer** on the 2D map. The fighter jets are **generic, festive** (grey, red-and-green
  smoke trails, no national markings).
- **Duration**: about **2 minutes** of journey time each. The gift-bringer keeps flying; delivery
  times do not change.
- **Camera**: while following, the camera **eases in** during an encounter and back out after, as
  it does for refreshments.
- **Sound**: a short sound for each kind (jet roar, UFO warble, honks...), made without recorded
  audio files, following the existing sound switch.
- **Info panel**: a **funny caption** while an encounter happens, a **mystery countdown** to the
  next one ("Something odd ahead in 12 min", the kind revealed only when it starts), an **encounter
  counter** (also in the end-of-journey summary) and an **encounter log** of the encounters so far.
- **Map pins**: encounter icons appear **only around the gift-bringer** while it happens; past
  encounters live in the log, not on the map.

## Clarifications

### Session 2026-12-21

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: How is the 2-minute encounter split into phases? → A: Arrive 30 s, act 60 s, leave 30 s. The
  visitor swoops in from behind (the space station from the horizon), does its act beside the
  gift-bringer, then leaves ahead or to the side.
- Q: Where does the caption go without making the panel taller? → A: It replaces the panel
  headline during the encounter (as the refreshment headline does) and is kept short (at most 60
  characters). A refreshment never coincides with an encounter, so the two never compete.
- Q: Where do the countdown, counter and log live? → A: One new "Encounters" fact in the panel: the
  count so far and, when one is coming, "next in 12:04" with no kind. The fact is a button that
  opens an "Encounters" dialog listing past encounters (newest first). The panel keeps its rows: in
  the two-column layout the new fact fills the free tenth cell; in the three-column layout the plan
  must keep the row count (e.g. by merging cells), checked by measurement.
- Q: Which local time and place does the log show? → A: The viewer's own clock time (like the rest of
  the app) and the "flying over" place where the encounter happened (country or sea), falling back to
  the next stop's country. An encounter counts (counter and log) from
  its start.
- Q: How close does the automatic camera zoom go? → A: The same as for refreshments (two zoom levels
  closer than the follow zoom, capped), restored afterwards.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Watch a fighter jet honour escort (Priority: P1)

A viewer following the live journey sees a few jets swoop in beside the gift-bringer, hold formation
for a while with red-and-green smoke trails, and peel off. The info panel shows a funny caption about
the honour escort.

**Why this priority**: This is the user's first idea and the template for every other kind: the
schedule data, the panel caption, the 3D figure next to the sleigh and the 2D icon.

**Independent Test**: Set the clock inside a scheduled jet escort and check that both views show the
jets next to the gift-bringer and the panel shows the escort caption; set it just before and just
after and check that nothing is shown.

**Acceptance Scenarios**:

1. **Given** the clock is inside a scheduled jet escort, **When** the user views the 3D globe near
   the gift-bringer, **Then** a few small generic jets fly in formation beside him.
2. **Given** the same moment, **When** the user views the 2D map, **Then** a jet icon is shown next
   to the gift-bringer.
3. **Given** the same moment, **When** the user reads the info panel, **Then** it shows the escort
   caption in the active gift-bringer's words.
4. **Given** the clock is outside any encounter, **When** the user looks at either view, **Then** no
   encounter figure, icon or caption is shown.

---

### User Story 2 - Every kind happens at least once (Priority: P1)

Over the whole journey the viewer can meet all seven kinds of encounter, scattered so they feel
random, about every two hours, without clashing with refreshments or deliveries.

**Why this priority**: The user's explicit rule: random, but each kind at least once.

**Independent Test**: Read the encounter schedule of each gift-bringer and check every kind appears
at least once, the gaps are about two hours, and no encounter overlaps a refreshment or a parked
delivery stop.

**Acceptance Scenarios**:

1. **Given** either gift-bringer's journey, **When** the encounters are listed, **Then** each of the
   seven kinds appears at least once.
2. **Given** the list, **When** consecutive encounters are compared, **Then** they are not in a
   fixed repeating order and no two in a row are the same kind.
3. **Given** any encounter, **When** its time window is compared with refreshments and delivery
   stops, **Then** it overlaps neither.
4. **Given** two viewers on different devices at the same moment, **When** they look, **Then** they
   see the same encounter.

---

### User Story 3 - Meet the other gift-bringer through a portal (Priority: P1)

Santa flies along when a shimmering portal opens and a ghostly Ježíšek on his cloud drifts out,
waves, and vanishes back through it. Watching Ježíšek's journey, Santa's sleigh appears the same way.

**Why this priority**: The user's third idea and the most characterful; it reuses the existing
gift-bringer figures.

**Independent Test**: Set the clock inside a parallel-dimension encounter for each gift-bringer and
check the visitor is the other gift-bringer, drawn see-through, and the caption names him.

**Acceptance Scenarios**:

1. **Given** Santa's journey inside a parallel-dimension encounter, **When** the user views the
   globe, **Then** a portal and a see-through Ježíšek fly beside Santa.
2. **Given** Ježíšek's journey at such a moment, **Then** the visitor is a see-through Santa sleigh.
3. **Given** the 2D map at that moment, **Then** a portal icon is shown next to the gift-bringer.

---

### User Story 4 - The other encounters (Priority: P2)

The viewer also meets a UFO (over a desert where possible), a stork courier, the space station
crew, a V of geese and a bunch of lost party balloons, each with its own figure, icon, caption and
sound.

**Why this priority**: Adds variety; each builds on the shared encounter machinery from P1.

**Independent Test**: For each kind, set the clock inside one of its encounters and check the 3D
figure, the 2D icon and the caption.

**Acceptance Scenarios**:

1. **Given** the clock inside an encounter of any kind, **When** the user views the globe, **Then**
   that kind's figure is shown beside (or, for the space station, above) the gift-bringer.
2. **Given** the same, **When** the user views the 2D map, **Then** that kind's icon is shown next
   to the gift-bringer.
3. **Given** a UFO encounter, **When** its place is checked, **Then** it lies over a desert if the
   journey crosses one in the available stretch of that time slot.
4. **Given** a geese or stork encounter, **When** its place is checked, **Then** it lies over land.

---

### User Story 5 - Mystery countdown, counter and log (Priority: P2)

The info panel teases "Something odd ahead in 12 min" without saying what, shows how many
encounters have happened so far, and lets the viewer open a log of past encounters (kind, caption,
where and when). The end-of-journey summary shows the total.

**Why this priority**: Makes encounters discoverable and lets viewers who missed one catch up.

**Independent Test**: Set the clock between two encounters and check the countdown, counter and log
contents; set it after the journey and check the summary.

**Acceptance Scenarios**:

1. **Given** the clock before an encounter, **When** the user reads the panel, **Then** a countdown
   to it is shown that does not reveal its kind.
2. **Given** the clock after some encounters, **When** the user opens the log, **Then** it lists
   exactly those encounters, newest first, each with its kind, caption, place and local time.
3. **Given** the journey is over, **When** the user reads the summary, **Then** it shows the total
   number of encounters.
4. **Given** no encounter is left, **Then** the countdown line is hidden; the counter and log stay.

---

### User Story 6 - Camera and sound join in (Priority: P3)

While the camera follows the gift-bringer, it eases closer during an encounter and back out after.
With sound on, each kind has its own short sound.

**Why this priority**: Polish that makes encounters noticeable; the feature works without it.

**Independent Test**: Follow the gift-bringer into an encounter and check the camera zoom goes in
and is restored; move the camera during it and check the automatic zoom stops.

**Acceptance Scenarios**:

1. **Given** the camera follows the gift-bringer, **When** an encounter starts, **Then** it eases
   closer and returns to the earlier zoom when the encounter ends.
2. **Given** the user moves or zooms the camera during an encounter, **Then** the automatic zoom
   stops and is not undone.
3. **Given** sound is on, **When** an encounter happens near the camera, **Then** its sound plays;
   with sound off nothing plays.

### Edge Cases

- **Opening the app mid-encounter**: the encounter is shown at its correct phase at once.
- **Preview / sped-up peek**: encounters play at the sped-up rate, the same as refreshments.
- **Reduced motion**: figures are shown in place without swooping animation; captions still show.
- **Text-only (no map) view**: caption, countdown, counter and log still show in the info panel.
- **Gift-bringer behind the planet**: the figures hide with him.
- **Switching gift-bringer**: the other gift-bringer's own schedule applies at once.
- **Before take-off and after the journey**: no encounter is in progress; the countdown before
  take-off points at the first one; after the journey only the counter and log remain.
- **Small phone layout**: the new panel lines do not push the panel taller than today.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The journey data MUST contain a fixed list of encounters for each gift-bringer, each
  with a kind, a time window inside a flight leg and a place on that leg's path; it MUST be generated
  by seeded rules and versioned with the rest of the route data.
- **FR-002**: Each gift-bringer's list MUST contain each of the seven kinds at least once, about
  every 2 hours of the journey (11 to 14 in total), with no two consecutive encounters of the same
  kind.
- **FR-003**: No encounter MAY overlap a refreshment or a delivery stop's parked time; each MUST lie
  wholly inside one flight.
- **FR-004**: Placement MUST be themed where the route allows: UFO over a desert when one lies on
  the available stretch, stork, geese and jets over land; other kinds anywhere in flight.
- **FR-005**: Each encounter MUST last about 2 minutes of journey time (arrive, act, leave phases)
  and MUST NOT change the gift-bringer's position, speed or any arrival time.
- **FR-006**: Whether an encounter is in progress, which one, its phase and the next upcoming one
  MUST be a pure function of route data, gift-bringer and instant, shared by both views and the
  info panel.
- **FR-007**: The 3D globe MUST show, during an encounter, a small animated figure for its kind next
  to the gift-bringer: 2-3 generic festive jets with red-and-green trails; a flying saucer with a
  light beam; a portal with a see-through copy of the other gift-bringer; a stork with a bundle; the
  space station passing above; a V of geese; a bunch of balloons, one of which the gift-bringer
  catches.
- **FR-008**: The 2D map MUST show an icon for the encounter's kind next to the gift-bringer during
  the encounter, and nothing for past or future encounters.
- **FR-009**: The info panel headline MUST show, during an encounter, a funny caption for it (at most
  60 characters) in the active gift-bringer's words; each kind MUST have several caption variants, chosen by the schedule so
  repeats of a kind read differently.
- **FR-010**: The info panel MUST show a countdown to the next encounter that does not reveal its
  kind, hidden when none is left.
- **FR-011**: The info panel MUST show the number of encounters so far, and the end-of-journey
  summary MUST show the total.
- **FR-012**: The panel's "Encounters" fact MUST open a dialog logging the encounters started so far
  (newest first) with kind, caption, place name and the viewer's clock time.
- **FR-013**: While the camera follows the gift-bringer, it MUST ease in during an encounter and
  restore the earlier zoom afterwards, unless the user moved or zoomed the camera meanwhile.
- **FR-014**: Each kind MUST have a short sound made without recorded audio files, played only when
  sound is on.
- **FR-015**: Encounter figures MUST respect reduced-motion settings and MUST NOT catch clicks meant
  for the map.
- **FR-016**: The new panel content MUST NOT make the info panel taller than today on desktop or on
  phones.
- **FR-017**: The fighter jets MUST carry no national markings.

### Key Entities

- **Encounter**: kind, gift-bringer, flight leg, position along the leg, start and end instant,
  caption variant, place name.
- **Encounter kind**: one of jets, UFO, parallel visitor, stork, space station, geese, balloons;
  owns its figure, icon, sound and caption variants.
- **Encounter state** (derived): current encounter and phase, next encounter and time to it, count
  so far, past encounters.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In each gift-bringer's journey, all 7 kinds occur at least once and there are 11 to
  14 encounters in total.
- **SC-002**: 0 encounters overlap a refreshment or a parked delivery stop, and every delivery
  arrival time is unchanged by the feature.
- **SC-003**: At any instant inside an encounter, both views and the panel agree on which encounter
  is happening (checked at fixed instants for every kind).
- **SC-004**: A viewer following the live journey for 2.5 hours sees at least one encounter (no
  gap between encounter starts exceeds 2.5 hours).
- **SC-005**: The app's frame rate during an encounter stays within the existing render budget.
- **SC-006**: The info panel height on phone and desktop layouts is unchanged.

## Assumptions

- Encounters reuse the refreshment approach (fixed data per leg, phase timing, camera ease-in,
  synthesised sound) and live in the same route data file.
- The space station is shown far above the gift-bringer at a size that reads as "high up", not to
  scale.
- Place names for the log come from the existing "flying over" geography.
- Captions are written in English, like the rest of the app.
