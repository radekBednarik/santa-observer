# Feature Specification: Floating Home – Santa's Sky Island and Ježíšek's Bethlehem Stable

**Feature Branch**: `014-floating-home`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "When Santa is preparing on North Pole, he is just hovers there. How about there would be some floating Santa Clause house, with sleight parked in garage and reindeers in stables? :) Grill me about this. Implementation is totally on you, use speckit skills, including analyze and converge. After implementation is done, create PR, wait for CI to pass then merge and delete branch."

**Today (baseline)**: Before the journey starts ("Santa is getting ready at the North Pole") and
after it ends ("Santa is back home at the North Pole"), the 3D globe shows the flying team (sleigh,
Santa and nine reindeer) simply hovering in the air at the home point, as if in flight. Nothing
marks Santa's home. In Ježíšek mode (specs/012) the child, his cloud and two angels hover the same
way over Bethlehem. In the 2D map the flat sleigh picture sits on the home point; no home is drawn.

**Decisions (2026-12-09, from the user's interview)**:

- **Floating in the sky**: Santa's home is a small, snowy **island floating in the air** above the
  North Pole (a magical sky island, rocky underneath, snow on top), carrying a cosy **house**, a
  **garage** where the sleigh is parked and **stables** where the reindeer stand.
- **When**: the home is a permanent landmark. Before departure and after the return the team is
  **parked** in it; during the journey the home stays, empty (garage and stables without the team,
  lights still on, smoke still rising).
- **Departure**: a short **roll-out animation** – doors open, the reindeer come out of the stables
  and line up in front of the sleigh, the sleigh rolls out of the garage, and the team lifts off.
  It is timed to **end exactly at departure**, so lift-off matches the countdown reaching zero and
  the journey's timing is unchanged.
- **Return**: a mirrored **landing animation** – the team lands on the island, the reindeer walk
  into the stables, the sleigh rolls into the garage, the doors close. It starts at the return time.
- **Extras**: chimney smoke and warm lit windows; a small lit Christmas tree with twinkling lights;
  parked reindeer **idle** (gently moving, not frozen); three small **elves** bustling in the yard.
- **Ježíšek**: in Ježíšek mode the home is a **nativity-style stable** in Bethlehem, also on a
  **floating** island (cloud-like, soft and light), with the **Star of Bethlehem** glowing above it,
  a **warm lantern glow** from its open front, and his **angels resting** at the stable while he is
  home; they take off with him.
- **2D map**: a small flat **house picture** (or stable picture for Ježíšek) marks the home.
- **Size**: the home scales **with the team** on screen, like the team does today, so it reads at
  any zoom and the parked team fits inside it.

## Clarifications

### Session 2026-12-09

The user asked for no further questions after the interview. These were resolved with the
recommended option and recorded here.

- Q: How long are the roll-out and landing animations? → A: **12 seconds** each. The roll-out
  runs from 12 s before departure to departure; the landing from the return time to 12 s after.
- Q: The flying team's position at departure is the home point. Where is the island? → A: The
  island floats a little **behind the home point**, opposite the direction of the first flight,
  so the team leaves over the island's front edge and is exactly on its flight path at
  departure. The island stays in place during and after the journey.
- Q: Which home is shown? → A: Only the chosen gift-bringer's home: the sky island at the North
  Pole for Santa, the stable island at Bethlehem for Ježíšek. Switching the gift-bringer switches
  the home at once, with no animation.
- Q: What happens when the visitor jumps in time (preview, reload, returning to the tab)? → A:
  The scene always shows what belongs to the current instant: a visitor who arrives 5 seconds
  before departure sees the roll-out already 7 seconds in; one who arrives later sees the team in
  flight. No animation is replayed or skipped by waiting.
- Q: Reduced motion? → A: When the visitor asks for reduced motion, there is no roll-out or
  landing: the team stays parked until departure and is shown in flight from departure on; after
  the return it is shown parked. Smoke, twinkling lights, idle reindeer and elves are still.
- Q: Low graphics quality? → A: The home is still drawn, but without animated smoke, twinkling or
  idle movement; the roll-out and landing still move the team (without the gallop), as flight
  does today under low quality.
- Q: Does the 2D view animate the roll-out? → A: No. The 2D map shows the house (or stable)
  picture at the home point and the sleigh picture as today; flat 2D has no lift-off to show.
- Q: Do texts, camera, sound or the countdown change? → A: No. "Getting ready" / "back home"
  texts, the follow camera, bells and countdown stay as they are.
- Q: How do elves look and what do they do? → A: Three small, toy-like built figures (green
  tunics, red pointed hats) walking short loops in the yard; they stay home during the journey.
- Q: How are Ježíšek and the angels shown while home? → A: Ježíšek rests inside the stable in
  his glow; the two angels sit on the stable roof and the yard, wings folded. At departure they
  rise and glide out with him on the same 12 s schedule; on return they come back the same way.
  Respectful and gentle, as in specs/012.
- Q: (Follow-up, 2026-12-09) The home is too small to see the elves, and zooming in at the North
  Pole snaps back. → A: The home grows faster than the team when zoomed in (up to about a third
  of the screen's shorter side per team length), the globe camera may centre on the North Pole
  and keeps the visitor's zoom there, and while following at home the camera looks at the home
  and turns once to show it from the front (again after a gift-bringer switch).
- Q: (Second follow-up, 2026-12-09) Ježíšek's stable covers most of the screen even zoomed out,
  and all of Israel at a one-country view. → A: Both homes get a **real-world size**: they shrink
  and grow exactly with the map, never below a small findable marker when zoomed far out and
  never above about a third of the screen when zoomed far in.
- Q: Exactly how many elves? → A: **Three**, each on its own short loop in the yard.
- Q: Does the home add anything for screen readers or keyboard users? → A: No. The home is
  decoration inside the map picture, like the sleigh; no new controls, announcements or texts.

## User Scenarios & Testing _(mandatory)_

### User Story 1 – Santa's home with the team parked (Priority: P1)

A visitor opens the 3D globe before the journey starts. At the North Pole they see a snowy island
floating in the air with a house, a garage with the sleigh inside and stables with the reindeer.
The windows glow, smoke curls from the chimney, a small tree twinkles, elves walk in the yard and
the reindeer move gently in their stalls.

**Why this priority**: this is the user's core request: Santa no longer just hovers while getting
ready.

**Independent Test**: preview an instant an hour before departure in the 3D view; check the home
is drawn at the North Pole with the sleigh in the garage and the reindeer in the stables, and no
team hovering in flight.

**Acceptance Scenarios**:

1. **Given** an instant before the roll-out starts, **When** the 3D view is shown, **Then** the
   floating island with house, garage and stables is visible at the North Pole, the sleigh with
   Santa is in the garage and all nine reindeer are in the stables, and no team is shown in
   flight pose.
2. **Given** the same instant, **Then** the windows glow warmly, smoke rises from the chimney, the
   tree's lights twinkle, three elves move in the yard and the parked reindeer move gently.
3. **Given** any zoom level, **Then** the home is drawn at a size that scales with the team, and
   the parked sleigh and reindeer fit inside the garage and stables.
4. **Given** the 2D map, **Then** a small house picture marks the North Pole and the sleigh picture
   is shown as today.

---

### User Story 2 – Roll-out and lift-off at departure (Priority: P1)

A visitor watches the last seconds of the countdown in 3D. Twelve seconds before zero the garage
and stable doors open, the reindeer step out and line up in front of the sleigh, the sleigh rolls
out and the team lifts off over the island's edge. When the countdown reaches zero the team is in
flight on its usual path.

**Why this priority**: the moment of departure is the highlight; without it the parked team would
jump into the sky.

**Independent Test**: preview instants 12 s, 6 s and 0 s before departure; check the team is
parked with doors closed, in the middle of the roll-out, and in its normal flight pose at the
home point.

**Acceptance Scenarios**:

1. **Given** 12 s or more before departure, **Then** the team is fully parked and the doors are
   closed.
2. **Given** an instant within the last 12 s, **Then** the doors are open and the team is between
   its parked and flight positions, further along the closer the instant is to departure.
3. **Given** the departure instant, **Then** the team is exactly where and how it is drawn in
   flight today (position, heading, height), with no jump between the last roll-out frame and the
   first flight frame.
4. **Given** the journey is under way, **Then** the island is still visible, the garage and
   stables are empty with their doors closed again, and the lights, smoke, tree and elves continue.
5. **Given** reduced motion is requested, **Then** the team stays parked until departure and is
   shown in flight from departure on, with no roll-out.

---

### User Story 3 – Landing back home (Priority: P2)

After the last stop the team flies back to the North Pole. At the return time it lands on the
island; the reindeer walk into the stables, the sleigh rolls into the garage and the doors close.
Afterwards the home looks as it did before the journey.

**Why this priority**: closes the story; without it the team would hover forever after return.

**Independent Test**: preview instants at the return time, 6 s after and 12 s after; check the
team in flight pose, mid-landing, and fully parked with doors closed.

**Acceptance Scenarios**:

1. **Given** the return instant, **Then** the team is in its flight pose at the home point, exactly
   as the last flight frame, with no jump.
2. **Given** an instant within 12 s after the return, **Then** the team is between its flight and
   parked positions, closer to parked the later the instant.
3. **Given** 12 s or more after the return, **Then** the team is fully parked, the doors are
   closed and the home matches the pre-departure scene.
4. **Given** reduced motion, **Then** from the return instant the team is shown parked.

---

### User Story 4 – Ježíšek's floating stable in Bethlehem (Priority: P2)

A visitor who chose Ježíšek sees, before his evening journey, a small nativity-style stable on a
soft floating island above Bethlehem, the Star of Bethlehem glowing above it, warm lantern light
from its open front, Ježíšek resting inside and his two angels resting on and beside the stable.
At departure they rise and glide off; on return they come back.

**Why this priority**: keeps parity with Ježíšek mode (specs/012) so his mode does not look
unfinished next to Santa's.

**Independent Test**: choose Ježíšek; preview before, during the last 12 s before, and after his
departure; check the stable, star, glow, the resting group, the lift-off and the empty stable.

**Acceptance Scenarios**:

1. **Given** Ježíšek is chosen and his departure is more than 12 s away, **Then** the floating
   stable is shown above Bethlehem with the star above it and a warm glow, Ježíšek inside and the
   angels resting, and Santa's North Pole home is not shown.
2. **Given** his last 12 s before departure, **Then** Ježíšek and the angels rise and glide out,
   reaching his flight pose exactly at departure.
3. **Given** his journey is under way, **Then** the stable, star and glow stay; the stable is
   empty.
4. **Given** the return, **Then** Ježíšek and the angels glide back and rest again within 12 s.
5. **Given** the 2D map, **Then** a small stable picture marks Bethlehem.
6. **Given** the visitor switches between Santa and Ježíšek, **Then** the shown home switches at
   once to the chosen gift-bringer's home and state.

---

### Edge Cases

- **Arriving mid-animation**: a page opened or a preview set inside the 12 s window shows the
  animation at the matching point (time-driven, not started by the visitor's arrival).
- **Hidden tab**: returning to a tab after the window shows the state for the current instant; no
  catch-up replay.
- **Camera far away**: the home and the parked team are only drawn when the home is on the
  visible side of the globe, as the team is today.
- **Follow mode at home**: following looks at the home (just behind the team on its island) and,
  once, turns to show it from the front; the visitor may then turn and zoom freely, and the zoom
  is kept. The globe camera may centre on the North Pole (MapLibre's own limit would not allow it
  when zoomed in); near the pole the zoom stops before the globe is drawn flat.
- **3D view lost or failed**: the fallback behaviour of specs/003 and specs/010 is unchanged; the
  home is part of the same 3D layer and is restored with it.
- **Gift-bringer switch during the roll-out**: the newly chosen home shows the newly chosen
  bringer's own state at that instant (their schedules differ by 6 hours).
- **Gifts**: no gifts drop while the team is parked or rolling out; gift release keeps following
  the journey state as today.
- **Polar placement**: the North Pole home must draw correctly in the 3D globe (no stretching or
  flipping at the pole).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: In the 3D view the app MUST draw the chosen gift-bringer's home at all times while
  its home point is on the visible side of the globe: for Santa a floating snowy island at the
  North Pole with a house, a garage and stables; for Ježíšek a floating soft cloud-like island at
  Bethlehem with a nativity-style stable.
- **FR-002**: The island MUST be drawn floating above the ground with a visible underside, placed
  slightly behind the home point opposite the first flight's direction.
- **FR-003**: More than 12 s before departure and 12 s or more after the return, Santa's sleigh
  (with Santa) MUST be drawn parked in the garage and all nine reindeer in the stables, and the
  in-flight team MUST NOT be drawn; for Ježíšek, he MUST rest inside the stable and the two
  angels at the stable.
- **FR-004**: During the 12 s before departure, the team MUST move from its parked pose to its
  flight pose at the home point (doors open, reindeer out and lined up, sleigh out, lift-off),
  and at the departure instant MUST equal the flight pose drawn today.
- **FR-005**: During the 12 s after the return, the team MUST move from its flight pose at the home
  point back to its parked pose (landing, reindeer in, sleigh in, doors closed), starting equal to
  the last flight frame.
- **FR-006**: Everything drawn MUST be a function of the current journey instant and the chosen
  gift-bringer; jumping in time MUST show the state for the new instant.
- **FR-007**: While the team is away, the home MUST stay drawn with empty garage and stables (or an
  empty stable) and closed doors (Ježíšek's stable front stays open).
- **FR-008**: Santa's home MUST show warmly glowing windows, chimney smoke, a small Christmas tree
  with twinkling lights, three elves moving in the yard, and parked reindeer that idle
  gently.
- **FR-009**: Ježíšek's home MUST show the Star of Bethlehem glowing above the stable and a warm
  lantern glow from its open front, in the gentle, respectful style of specs/012.
- **FR-010**: The home MUST have a real-world size, so it shrinks and grows exactly with the map
  (a small part of a one-country view), with a small minimum on-screen size when zoomed far out
  and a maximum of about a third of the screen when zoomed far in, so the house, elves and parked
  team can be seen closely. The parked team is drawn at the home's size and returns to its own
  size through the lift-off.
- **FR-011**: With reduced motion requested, the roll-out and landing MUST be skipped (parked
  before departure and from the return on, in flight between), and smoke, twinkling, idle movement
  and elves MUST be still.
- **FR-012**: With low graphics quality, the home MUST still be drawn, but smoke, twinkling and idle
  movement MUST be still; the roll-out and landing still move the team without the gallop.
- **FR-013**: In the 2D map, a small flat house picture MUST mark the North Pole for Santa and a
  small stable picture Bethlehem for Ježíšek, in the same style as the 2D sleigh picture; the
  sleigh picture stays as today and is drawn above the home picture.
- **FR-014**: Switching the gift-bringer MUST switch the home shown in both views immediately.
- **FR-015**: Journey timing, texts, countdown, camera behaviour, sound and gift totals MUST NOT
  change.
- **FR-016**: The home MUST be built from simple shapes in the app (no new downloaded models or
  paid assets), like the sleigh and Ježíšek.
- **FR-017**: The home MUST NOT bring the 3D view below the frame-rate targets of the constitution
  (60 fps on a recent laptop, 30 fps on a mid-range phone).

### Key Entities

- **Home**: the chosen gift-bringer's home point (North Pole or Bethlehem), the island placement
  relative to it, and its kind (Santa's compound or Ježíšek's stable).
- **Home phase**: where the team is relative to home at an instant: parked, leaving (with progress
  0 to 1 over the 12 s before departure), away, or landing (progress 0 to 1 over the 12 s after
  the return).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: At any preview instant more than 12 s before departure, the 3D view shows the home
  with the full team parked and no hovering team, for both gift-bringers.
- **SC-002**: At the departure instant and the return instant, the drawn team pose differs from
  the plain flight pose by nothing a viewer can see (no visible jump in position, heading or
  height between consecutive frames).
- **SC-003**: The roll-out and landing each last 12 s (± one frame), and at the midpoint the team
  is visibly between parked and flight.
- **SC-004**: The home is visible at the home point during the whole journey for the chosen
  gift-bringer, and is never shown for the other one.
- **SC-005**: The 3D view keeps at least 30 fps on a mid-range phone and 60 fps on a recent
  laptop with the home in view.
- **SC-006**: The 2D map marks the home with a picture for both gift-bringers.

## Assumptions

- The North Pole home point and Bethlehem are the existing route start/end points (specs/012).
- The 3D team, sleigh, reindeer and Ježíšek models from specs/003, 011 and 012 are reused for the
  parked and moving team.
- Timing windows (12 s) are short compared to the time between departure and the first stop, so
  the animations never overlap other journey events.
- Snowfall, map backgrounds, trail, stop gifts and the first-visit guide are unchanged.
- The 2D picture of the home is a static image; it does not animate.
