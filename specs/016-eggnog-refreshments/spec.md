# Feature Specification: Eggnog Refreshments – Pit Stops and Air Drops

**Feature Branch**: `016-eggnog-refreshments`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Being a Santa on whole 24 hour stretch is a hard work. So his elves decided, that they will help him with refreshments. There are two ways, how Santa can refresh himself with some eggnog. First, there are pit stops on the way, where he can stop, drink some eggnogg and continue on his way. Second, where he does not want to stop or is in hurry, elf pilot will arrive with a plane, and drop a basket with eggnog on the rope to santa on sleigh. He will drink it, return the basket and elf flies away."

**Today (baseline)**: The gift-bringer flies from delivery stop to delivery stop, reaching each one
at local midnight and parking there for 20 seconds. Nothing happens between stops except flying (and
dropping gifts over land). There is no notion of rest or refreshment on the journey.

**Decisions (2026-12-10, from the user's interview)**:

- **Two kinds of refreshment**: a **pit stop** (the gift-bringer lands at a refreshment stand,
  drinks, takes off) and an **air drop** (a helper flies in, lowers a basket on a rope to the sleigh,
  the gift-bringer drinks in flight, the basket goes back up, the helper flies away).
- **Pit stop places**: refreshment stands are **their own places on the flight between two
  delivery stops**, not delivery stops. Delivery stops keep their local-midnight arrival times; the
  flight before and after a pit stop is faster to make room for it.
- **Placement**: the refreshments are **fixed, versioned journey data**, generated once by rules and
  identical for every viewer. **About every 2 hours** of the journey (roughly 10 to 12 in total).
- **Which kind**: **pit stops over land**, **air drops over water** (Santa is in a hurry over the
  ocean and cannot land).
- **Durations**: a pit stop lasts about **3 minutes**, an air drop about **2 minutes** of journey
  time.
- **Ježíšek**: also refreshes, on his own 6-hours-earlier schedule, with **hot cocoa**. His stands
  are run by angels and his air drops are delivered by **two angels carrying the basket** (no plane).
- **2D view**: refreshment stands are shown as **mug markers**; during an air drop a **small plane
  (or angels) icon** appears next to the gift-bringer with a **dashed rope line**; the gift-bringer
  marker shows a **mug badge** while drinking.
- **Stands on the map**: **all** stands are shown **all the time**; already visited stands look used.
- **Info panel**: the **current refreshment**, the **next refreshment with a countdown**, and a
  **counter of mugs drunk** (eggnog or cocoa), which also appears in the end-of-journey summary.
- **Sound**: a plane engine drone during air drops and a pour/sip sound when drinking, following the
  existing sound on/off setting, made without recorded audio files.
- **3D look**: the elf plane is a **small vintage red-and-green biplane** with an elf pilot and the
  basket hanging on a rope beneath it. A Santa stand is a **festive wooden hut** with a striped
  awning, a steaming mug sign and an elf; Ježíšek's stand is the same kind of hut run by an angel
  with a cocoa sign.
- **Camera**: while the camera follows the gift-bringer (including the chase view), it **eases in
  for a closer look** during a refreshment and back out afterwards. If the user moves or zooms the
  camera during the refreshment, the automatic zoom stops and is not undone.
- **Stand names**: **fun elf names** plus the country, e.g. "Jingle's Eggnog Shack, Egypt".

## Clarifications

### Session 2026-12-10

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: How long is each phase of a refreshment? → A: Pit stop (180 s): landing 20 s, drinking 140 s,
  take-off 20 s. Air drop (120 s): fly-in 25 s, lower 15 s, drink 40 s, raise 15 s, fly-away 25 s.
- Q: What are Ježíšek's stands called, given Santa's have elf names? → A: Each stand has two names in
  the data: an elf name for Santa (e.g. "Jingle's Eggnog Shack") and an angel name for Ježíšek (e.g.
  "Angel Gabriel's Cocoa Corner"); the active gift-bringer's name is shown.
- Q: How does the gift-bringer sit at a pit stop? → A: He descends from flight height to the ground
  beside the hut during landing, keeps the heading of the leg while parked (no turn), and climbs
  back to flight height during take-off; in 2D the marker stays on the stand.
- Q: How close does the automatic camera zoom go? → A: Two zoom levels closer than the current
  follow zoom, capped at the closest zoom the follow view allows; the earlier zoom is restored
  afterwards (the tilt is not changed).
- Q: What does the info panel show when no refreshment is left? → A: The "next refreshment" line is
  hidden; the mug counter stays visible until the end of the season, also in the summary.

### Follow-up 2026-12-10 (user feedback after merge)

- While the gift-bringer stands at a pit stop (its drinking phase) the reindeer stop galloping and
  the team stops bobbing; they gallop again from the take-off. Ježíšek folds his wings while parked.
- On the 3D globe the flat stand mugs are not shown (the 3D huts replace them, like the flat
  gifts); they stay clickable for the stand card. The huts are drawn even while the gift-bringer
  is behind the planet.
- Santa's trail is the Christmas-lights string alone: the yellow glow line under it is removed
  (this supersedes, for Santa, the stronger night glow of specs/015 FR-016). Ježíšek's golden
  stardust keeps its glow.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Watch Santa stop for eggnog at a pit stop (Priority: P1)

A viewer watching the live journey sees Santa leave a delivery stop, fly to a festive refreshment
stand, land beside it, drink a mug of eggnog for about three minutes and take off again towards the
next delivery stop, which he still reaches at local midnight.

**Why this priority**: The pit stop is the core of the feature and the most visible new moment in
the journey. It introduces the refreshment data, the timing change on a leg and the stand visuals
that everything else builds on.

**Independent Test**: Set the clock to a moment inside a scheduled pit stop and check that the
gift-bringer is parked at the stand, the info panel says he is refreshing at that stand, and the
next delivery stop's arrival time is unchanged.

**Acceptance Scenarios**:

1. **Given** the clock is inside a scheduled pit stop, **When** the user views either the 2D map or
   the 3D globe, **Then** the gift-bringer is shown parked at that stand's position and the info
   panel reads that he is refreshing at that stand (name and country).
2. **Given** a leg with a pit stop, **When** the clock moves from the start of the leg to its end,
   **Then** the gift-bringer reaches the stand, stays there for the pit stop's duration, continues
   along the same path, and reaches the next delivery stop at the same instant as without the pit
   stop.
3. **Given** any moment of the journey, **When** the user looks at the map, **Then** every pit stop
   stand of the active gift-bringer is shown, and stands the gift-bringer has already left look used.
4. **Given** the 3D globe close to a stand, **When** the user looks at it, **Then** it shows a small
   wooden hut with a striped awning, a steaming mug sign and an elf (an angel with a cocoa sign for
   Ježíšek).

---

### User Story 2 - Watch an elf plane drop eggnog over the ocean (Priority: P1)

A viewer watching Santa fly over the ocean sees a little biplane fly up to the sleigh, lower a basket
of eggnog on a rope, wait while Santa drinks, pull the basket back up and fly away. Santa does not
slow down or stop.

**Why this priority**: The air drop is the second half of the user's request and the most playful
moment. It is independent of pit stops and can ship on its own.

**Independent Test**: Set the clock to a moment in each phase of a scheduled air drop and check
where the plane and the basket are relative to the sleigh and what the info panel says.

**Acceptance Scenarios**:

1. **Given** the clock is inside a scheduled air drop, **When** the user views the 3D globe near the
   gift-bringer, **Then** a small vintage biplane with an elf pilot flies alongside and slightly
   above the sleigh, with a basket on a rope (two angels carrying the basket for Ježíšek).
2. **Given** an air drop, **When** the clock moves through it, **Then** it plays in order: the
   helper flies in, the basket is lowered to the sleigh, the gift-bringer drinks, the basket goes
   back up, the helper flies away and disappears.
3. **Given** an air drop, **When** compared with the same leg without it, **Then** the gift-bringer's
   position, speed and timing are unchanged.
4. **Given** the 2D map during an air drop, **When** the user looks at the gift-bringer, **Then** a
   small plane icon (angels icon for Ježíšek) appears beside the marker joined to it by a dashed rope
   line while the basket is down, and the marker shows a mug badge while drinking.

---

### User Story 3 - Know what refreshment comes next and how many were had (Priority: P2)

A viewer can read in the info panel what the gift-bringer is drinking right now, when and where the
next refreshment will be, and how many mugs he has had so far. At the end of the journey the summary
shows the total.

**Why this priority**: It turns the refreshments from chance sightings into something people can
plan to watch, and adds a fun statistic. It depends on the refreshment data from stories 1 and 2.

**Independent Test**: Set the clock before, during and after refreshments and after the return home,
and read the info panel and summary.

**Acceptance Scenarios**:

1. **Given** the journey is under way and a refreshment is still ahead, **When** the user opens the
   info panel, **Then** it shows the next refreshment's kind (pit stop at a named stand, or air drop)
   and a countdown to its start.
2. **Given** the clock is inside a refreshment, **When** the user opens the info panel, **Then** it
   shows that the gift-bringer is refreshing, with the stand name and country for a pit stop or "air
   drop" for an air drop.
3. **Given** any moment, **When** the user reads the mug counter, **Then** it equals the number of
   refreshments whose drinking part has finished, and it never decreases as time moves forward.
4. **Given** the gift-bringer has returned home, **When** the user sees the summary, **Then** it
   includes the total number of mugs drunk (eggnog for Santa, cocoa for Ježíšek).
5. **Given** the clock is before departure, **When** the user sees the countdown view, **Then** it
   lists the first refreshment (no mugs have been drunk yet).

---

### User Story 4 - Get a closer look automatically (Priority: P3)

A viewer who follows the gift-bringer sees the camera ease in when a refreshment starts so the stand
or the plane is clearly visible, then ease back out when it ends. A viewer who adjusts the camera
during the refreshment keeps the view they chose.

**Why this priority**: It makes the moments easy to see without extra clicks, but the feature works
without it.

**Independent Test**: In follow mode, move the clock into a refreshment and check the camera zoom
eases in and back out afterwards; repeat while zooming manually during the refreshment and check the
camera is not changed back.

**Acceptance Scenarios**:

1. **Given** the camera follows the gift-bringer (follow or chase view), **When** a refreshment
   starts, **Then** the camera eases in to a closer view and, when the refreshment ends, eases back
   to the view it had before.
2. **Given** an automatic zoom in progress, **When** the user zooms, pans or rotates the camera,
   **Then** the automatic zoom stops at once and the camera is not returned to its earlier view when
   the refreshment ends.
3. **Given** the camera is not following the gift-bringer, **When** a refreshment starts, **Then**
   the camera does not move.

---

### User Story 5 - Hear the refreshments (Priority: P3)

A viewer with sound on hears a small propeller-plane drone while the elf plane is near during an air
drop, and a pour/sip sound when the gift-bringer drinks.

**Why this priority**: Adds atmosphere; purely additive.

**Independent Test**: With sound on, enter an air drop and a pit stop and check that the sounds
start and stop with the matching phases; with sound off, check nothing plays.

**Acceptance Scenarios**:

1. **Given** sound is on, **When** an air drop's helper is flying in, waiting or flying away,
   **Then** a soft propeller drone plays (Santa only; Ježíšek's angels make no engine sound) and
   fades out when the helper leaves.
2. **Given** sound is on, **When** the drinking part of any refreshment starts, **Then** a short
   pour/sip sound plays once.
3. **Given** sound is off, **When** a refreshment happens, **Then** no refreshment sound plays.

---

### Edge Cases

- **Page opened mid-refreshment**: the refreshment is shown in the phase matching the clock (no
  restart from the beginning); its sounds and automatic zoom start from that moment only if it still
  has a meaningful part left (the zoom does not start in the last 15 seconds).
- **Preview mode / time jumps**: jumping the clock into, across or out of a refreshment shows the
  correct state at once; skipped refreshments still count in the mug counter; no sound plays for
  refreshments that were jumped over.
- **Switching gift-bringer**: switching between Santa and Ježíšek switches the stands, refreshment
  schedule, drink name and helpers at once.
- **Switching 2D/3D during a refreshment**: the refreshment continues in the other view in the same
  phase.
- **Before departure / after return**: all stands are shown (unused before departure, all used after
  return); no plane or basket is visible.
- **Low quality mode**: the stands and helpers are still shown, possibly simplified; the refreshment
  timing is identical.
- **Reduced motion preference**: the automatic camera zoom is skipped.
- **Tab in background**: on return, the state matches the clock (as for the rest of the journey); no
  backlog of sounds plays.
- **Gift counting**: while parked at a pit stop no gifts are dropped; the total delivered by the end
  of the journey is unchanged.
- **Polar and date-line legs**: refreshments are not placed on the first leg (leaving home) or the
  last leg (returning home), so both gift-bringers' differing home legs never hold a refreshment.

## Requirements _(mandatory)_

### Functional Requirements

**Refreshment schedule**

- **FR-001**: The journey data MUST include a fixed, versioned list of refreshments. Each refreshment
  MUST have a kind (pit stop or air drop), the leg it happens on (between two consecutive delivery
  stops), where on that leg it happens, and its duration. Pit stops MUST also have a stand name and
  country.
- **FR-002**: The refreshment list MUST be generated by a repeatable script from the route by these
  rules: roughly one refreshment per 2 hours of journey (10 to 12 in total); pit stops only where the
  path is over land, air drops only where the path is over water for the whole air drop; no
  refreshment on the leg leaving home or the leg returning home; refreshments in time order, never
  overlapping, at least 1 hour apart.
- **FR-003**: A pit stop MUST only be placed on a leg long enough that the flight time left on that
  leg after removing the pit stop is at least half of the leg's original flight time.
- **FR-004**: The refreshment list MUST be validated when the journey data is loaded; invalid data
  (unknown leg, position outside the leg, overlapping refreshments, pit stop over water) MUST be
  rejected like other invalid route data.
- **FR-005**: The refreshment state at any instant (none, or which refreshment and which phase, plus
  the mug count and next refreshment) MUST be a pure function of the journey data, the chosen
  gift-bringer and the instant, shared by both views.

**Pit stops**

- **FR-006**: A pit stop stand MUST lie exactly on the gift-bringer's flight path of its leg. The
  gift-bringer MUST fly along the unchanged path to the stand, stay parked there for the pit stop's
  duration, then fly on along the same path.
- **FR-007**: Arrival times at all delivery stops MUST stay exactly as without refreshments. The
  flight on a leg with a pit stop MUST be evenly faster so that the leg still ends at the original
  arrival time.
- **FR-008**: A pit stop (180 s) MUST have three phases: landing (20 s, the gift-bringer descends
  from flight height to the ground beside the stand), drinking (140 s), take-off (20 s, he climbs
  back to flight height). While parked he keeps the leg's heading; in 2D the marker stays on the
  stand.
- **FR-009**: While parked at a pit stop, the gift-bringer MUST drop no gifts; the total gifts
  delivered at the end of the journey MUST stay the same as today.
- **FR-010**: All stands of the active gift-bringer MUST be shown on both views at all times;
  stands the gift-bringer has already left MUST look used (e.g. dimmed, no steam).
- **FR-011**: In 3D a Santa stand MUST look like a small wooden hut with a striped awning, a
  steaming mug sign and an elf; a Ježíšek stand MUST be a similar hut run by an angel with a cocoa
  sign. In 2D a stand MUST be a mug marker.
- **FR-012**: Selecting a stand marker MUST show its name, country, kind and its time (planned or
  already visited) in the same way delivery stop details are shown. Each stand has an elf name
  (shown for Santa) and an angel name (shown for Ježíšek).

**Air drops**

- **FR-013**: An air drop MUST NOT change the gift-bringer's path, speed or timing.
- **FR-014**: An air drop (120 s) MUST have five phases in order, lasting 25, 15, 40, 15 and 25
  seconds: fly-in (the helper approaches from behind
  and settles above the sleigh), lower (the basket is lowered on a rope to the sleigh), drink, raise
  (the basket goes back up), fly-away (the helper climbs away and disappears).
- **FR-015**: In 3D Santa's helper MUST be a small vintage red-and-green biplane with an elf pilot and
  a basket on a rope; Ježíšek's helpers MUST be two angels carrying the basket between them. The
  helper MUST stay close enough to the sleigh to be seen in the follow view.
- **FR-016**: In 2D, during an air drop, a small plane icon (angels icon for Ježíšek) MUST appear
  beside the gift-bringer marker, with a dashed rope line from it to the marker while the basket is
  down (lower, drink and raise phases).

**Drinking, counter and info panel**

- **FR-017**: During the drinking phase of any refreshment, the 2D gift-bringer marker MUST show a
  mug badge and the 3D gift-bringer MUST visibly hold or have a mug at the sleigh.
- **FR-018**: The info panel MUST show, during a refreshment, that the gift-bringer is refreshing and
  where (stand name and country, or "air drop"), and otherwise the next refreshment's kind, place
  (stand name, or "air drop") and a countdown to its start; when none remains the next-refreshment
  line is hidden.
- **FR-019**: The info panel MUST show a mug counter equal to the number of refreshments whose
  drinking phase has ended. The end-of-journey summary MUST show the total.
- **FR-020**: Santa's drink MUST be called eggnog and Ježíšek's hot cocoa in all texts; texts MUST
  follow the active gift-bringer's existing language rules.

**Camera**

- **FR-021**: While the camera follows the gift-bringer on the 3D globe (follow or chase view; in the
  2D map any camera input already ends following, and the interview did not choose 2D) and a refreshment
  starts, the camera MUST ease in over about 2 seconds to a view two zoom levels closer (capped at
  the closest zoom the follow view allows), and ease back to the earlier zoom over about 2
  seconds when the refreshment ends.
- **FR-022**: Any user camera input (zoom, pan, rotate, tilt) during a refreshment MUST stop the
  automatic zoom at once; the camera MUST then not be returned to the earlier view.
- **FR-023**: The automatic zoom MUST be skipped when the user prefers reduced motion, when the
  camera is not following the gift-bringer, or when fewer than 15 seconds of the refreshment remain.

**Sound**

- **FR-024**: With sound on, a soft propeller drone MUST play during Santa's air drops (fly-in to
  fly-away) and a short pour/sip sound MUST play once when a drinking phase starts. With sound off
  nothing plays. The sounds MUST be generated in the browser (no recorded audio files).
- **FR-025**: Refreshment sounds MUST NOT play for refreshments the clock jumps over, and MUST stop
  when the tab is hidden, the sound is turned off, or the refreshment ends.

**Views and quality**

- **FR-026**: Refreshments MUST be shown in both the 2D map and the 3D globe with the same timing
  and phases (Constitution II).
- **FR-027**: In low-quality mode the stands and helpers MAY be simplified but MUST still be shown;
  the frame-rate targets of the constitution MUST still be met.

### Key Entities

- **Refreshment**: one planned refreshment. Kind (pit stop or air drop), leg index (between delivery
  stop k-1 and k), position along the leg (fraction of the leg's path), start time within the leg,
  duration in seconds. For pit stops: an elf stand name, an angel stand name and the country. Belongs to the route data version.
- **Refreshment stand**: the place of a pit stop: elf and angel names, country, position (on the leg's path). Shown
  on the map; state unused, in use, used.
- **Refreshment state**: derived per instant: current refreshment and phase (with progress within
  the phase), next refreshment and its start time, mugs drunk so far.
- **Helper**: the elf biplane (Santa) or the pair of angels (Ježíšek) that delivers an air drop;
  its position is derived from the gift-bringer's position and the air drop phase.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For every one of the 340 delivery stops, the arrival time with refreshments equals the
  arrival time without them (0 seconds difference), for both gift-bringers.
- **SC-002**: The journey holds 10 to 12 refreshments, with both kinds present, and the gap between
  the starts of two consecutive refreshments is between 1 and 3.5 hours.
- **SC-003**: For any instant, both views show the same refreshment, phase and mug count.
- **SC-004**: A viewer who opens the app at any moment during the journey can read the time until
  the next refreshment in the info panel without any extra clicks.
- **SC-005**: Total gifts delivered at the end of the journey are unchanged by the feature.
- **SC-006**: Frame rate during a refreshment stays within the constitution's targets (60 fps on a
  recent laptop, 30 fps on a mid-range phone) in both views.
- **SC-007**: In follow view, the stand or the helper is clearly visible (at least 20 pixels tall
  on a 1280x800 screen) during the drinking phase without the user moving the camera.

## Assumptions

- The refreshment data is part of the route data package and versioned with it (a new route data
  version); it is regenerated only when the route changes.
- Ježíšek's refreshments use the same places and phases as Santa's, shifted 6 hours earlier like
  every other time on his route; only the drink, helpers and stand look differ.
- The existing sound setting (on/off) and its rules about when sounds may play apply unchanged.
- Stand names are invented, festive and family-friendly; each stand's elf name and angel name are
  unique.
- The helper (plane or angels) has no effect on the gift-bringer's model or path; it is purely
  visual.
- No new user setting is added: refreshments are always part of the journey.
- Accessibility: refreshment information in the info panel is text and is announced like the rest of
  the panel; the mug badge has a text alternative.
