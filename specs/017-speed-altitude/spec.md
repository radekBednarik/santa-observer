# Feature Specification: Speed and Altitude Readouts

**Feature Branch**: `017-speed-altitude`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "As a user, I want to see additional information about gift giver, when he is on the way: 1) speed (km/h) and 2) altitude (m)."

**Today (baseline)**: While the gift-bringer (Santa or Ježíšek) is on the way, the journey summary
panel shows the next stop, a countdown to it, stops visited, gifts delivered and the eggnog/cocoa
refreshment facts. The gift-bringer flies each leg at one even speed, which can be anything from a
few hundred km/h on short hops to well over 100,000 km/h on long legs. The journey has no notion of
height above the ground.

**Decisions (2026-12-11, from the user's interview)**:

- **Altitude profile**: on the ground the altitude is 0 m. After take-off the gift-bringer
  **climbs**, then **cruises**, then **descends** before landing. The cruise altitude **scales with
  the leg's length**: short hops stay low (about 300 m), long legs cruise high (up to 10,000 m).
  Landing at an eggnog/cocoa pit stop also descends to 0 m, and the climb starts again afterwards.
- **Speed readout**: the shown speed **eases up from 0** after take-off and **down to 0** before
  landing, in step with the climb and the descent. At cruise it shows the leg's real average flying
  speed. The movement of the gift-bringer on the map stays exactly as it is today.
- **Ramp length**: the climb, the descent and the speed ramps take **up to about 2 minutes** each,
  shorter on short flights so that they always fit.
- **Parked**: while delivering at a stop or standing at a pit stop, both readouts stay visible and
  read **0 km/h** and **0 m**.
- **Air drop**: during an eggnog/cocoa air drop the gift-bringer **dips and slows down** for the
  hand-over, then recovers to cruise.
- **Precision**: speed to the nearest **10 km/h**, altitude to the nearest **10 m**, written with the
  visitor's own thousands separator (for example "23,140 km/h" and "8,350 m").
- **Placement**: two new rows in the **journey summary panel only** (which also appears in the
  text-only view for devices that cannot show the map). No map label, and the 3D sleigh model does
  not change its height.

## Clarifications

### Session 2026-12-11

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: How exactly does the cruise altitude grow with the leg's length? → A: 10 m per km of the leg's
  flight path length, at least 300 m and at most 10,000 m (so 1,000 km or more cruises at
  10,000 m). The whole leg's length counts, also for both parts of a leg split by a pit stop.
- Q: What shape do the rises and falls have? → A: An ease-in-ease-out curve (slow at both ends,
  fastest in the middle), the same for speed and altitude, so both readouts move together.
- Q: How does the air-drop dip map onto the air drop's phases? → A: Down during the 25 s fly-in,
  held low through lowering, drinking and raising the basket (70 s), back up during the 25 s
  fly-away, using the same ease-in-ease-out curve.
- Q: Where in the panel do the two rows go? → A: Right after "Arrives in" and before "Stops
  visited", Speed first, then Altitude: the flight facts sit together.
- Q: What does a readout show when its rounded value is 0 during the first or last instants of a
  flight? → A: "0 km/h" or "0 m", exactly as rounding gives; no special wording.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how fast the gift-bringer flies (Priority: P1)

While the gift-bringer is on the way, a visitor opens the journey summary panel and sees the current
speed in km/h. The number changes as the gift-bringer takes off, cruises and lands, and reads 0 km/h
while he delivers gifts at a stop.

**Why this priority**: Speed is the most striking fact of the journey (thousands of km/h) and the
simplest of the two readouts to understand; on its own it already delivers the feature's value.

**Independent Test**: Set the journey to a fixed instant in the middle of a long leg, open the
summary panel and check that a "Speed" row shows the leg's average speed rounded to 10 km/h; set it
to an instant during a delivery and check it shows 0 km/h.

**Acceptance Scenarios**:

1. **Given** the gift-bringer is cruising in the middle of a leg, **When** the visitor looks at the
   summary panel, **Then** a "Speed" row shows the leg's average flying speed in km/h, rounded to the
   nearest 10 km/h.
2. **Given** the gift-bringer took off 10 seconds ago on a long leg, **When** the visitor looks at
   the summary panel, **Then** the speed shown is greater than 0 and lower than the cruise speed of
   that leg.
3. **Given** the gift-bringer will land in 10 seconds, **When** the visitor looks at the summary
   panel, **Then** the speed shown is greater than 0 and lower than the cruise speed of that leg.
4. **Given** the gift-bringer is delivering gifts at a stop, **When** the visitor looks at the
   summary panel, **Then** the speed reads "0 km/h".
5. **Given** the gift-bringer is standing at a pit stop, **When** the visitor looks at the summary
   panel, **Then** the speed reads "0 km/h".

---

### User Story 2 - See how high the gift-bringer flies (Priority: P2)

While the gift-bringer is on the way, the visitor also sees his altitude in metres. He climbs after
every take-off, cruises higher on long legs than on short hops, descends before every landing and
reads 0 m on the ground.

**Why this priority**: Altitude adds a second, playful dimension to the flight, but it is invented
for the story and only makes sense next to the speed.

**Independent Test**: Set the journey to fixed instants at the start, middle and end of a long leg
and of a short hop, and check that the "Altitude" row climbs, cruises and descends as described,
with the long leg cruising higher than the short hop.

**Acceptance Scenarios**:

1. **Given** the gift-bringer is cruising on a long leg (1,000 km or more), **When** the visitor
   looks at the summary panel, **Then** an "Altitude" row shows 10,000 m.
2. **Given** the gift-bringer is cruising on a short hop, **When** the visitor looks at the summary
   panel, **Then** the altitude shown is lower than on a long leg and at least 300 m.
3. **Given** the gift-bringer took off a few seconds ago, **When** the visitor watches the panel for
   a while, **Then** the altitude rises step by step until it reaches the cruise altitude.
4. **Given** the gift-bringer is about to land at a delivery stop or a pit stop, **When** the visitor
   watches the panel, **Then** the altitude falls step by step and reads "0 m" once he has landed.
5. **Given** the gift-bringer is delivering gifts or standing at a pit stop, **When** the visitor
   looks at the summary panel, **Then** the altitude reads "0 m".

---

### User Story 3 - Air drop dip (Priority: P3)

When a helper brings eggnog (or angels bring cocoa) in flight, the gift-bringer drops a little lower
and slows down to take the basket, then climbs back and speeds up to cruise again.

**Why this priority**: A small storytelling touch on top of the two readouts; it only matters during
the ten or so air drops of the journey.

**Independent Test**: Set the journey to an instant in the middle of an air drop and check that both
the speed and the altitude are below the cruise values of that leg; set it to just after the air
drop's end (after the recovery) and check they are back at cruise.

**Acceptance Scenarios**:

1. **Given** an air drop is in its drinking phase, **When** the visitor looks at the summary panel,
   **Then** the speed and the altitude are both lower than the cruise values of the same leg, and
   neither reads 0.
2. **Given** an air drop has just ended and the leg continues, **When** the recovery time has
   passed, **Then** the speed and the altitude are back at the cruise values of the leg.
3. **Given** an air drop is in progress, **When** the visitor watches the map, **Then** the
   gift-bringer's movement on the map is the same as without this feature.

---

### Edge Cases

- **Very short hops** (a flight of a minute or less): climb and descent share the flight time, so
  the gift-bringer may never reach a cruise phase; the readouts rise and fall smoothly and stay
  within the cruise values.
- **Leg with a pit stop**: the flight is split in two parts around the stand; each part has its own
  climb and descent, and both readouts are 0 while parked.
- **Air drop near the start or end of a flight part**: the dip never takes the readouts above the
  climb/descent profile, so the values never jump up near a take-off or landing.
- **Before departure and after return**: the summary panel is not shown (unchanged), so neither
  readout appears.
- **Ježíšek mode**: the same readouts appear for Ježíšek, computed from his own journey.
- **Text-only view** (no map possible): the readouts appear there too, as part of the summary panel.
- **Preview mode at high replay speed**: the readouts follow the replayed journey time, like every
  other fact in the panel.
- **Very fast legs** (over 100,000 km/h): the number is shown in full with thousands separators,
  without abbreviation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While the summary panel is shown (the gift-bringer is on the way: flying or parked at
  a stop), it MUST show a "Speed" row with the current speed in km/h and an "Altitude" row with the
  current altitude in metres.
- **FR-002**: Both readouts MUST be pure results of the journey data and the journey time: every
  visitor looking at the same instant sees the same numbers, in both the 2D and the 3D view.
- **FR-003**: While parked at a delivery stop or standing at a pit stop, the speed MUST be 0 km/h and
  the altitude MUST be 0 m.
- **FR-004**: Each flight part (from a take-off to the next landing, where landing at a pit stop
  ends a part) MUST have a cruise speed equal to the even flying speed of the gift-bringer on the
  map in that part.
- **FR-005**: Each flight part MUST have a cruise altitude of 10 m per km of its leg's flight path
  length, at least 300 m and at most 10,000 m. Both parts of a leg split by a pit stop use the whole
  leg's length.
- **FR-006**: At the start of each flight part both readouts MUST rise from 0 to cruise, and at its
  end both MUST fall from cruise to 0, on an ease-in-ease-out curve. Each rise and each fall MUST take
  at most 2 minutes of journey time and at most a third of the flight part, so that both always fit.
- **FR-007**: During an air drop both readouts MUST dip below the cruise values: down during the
  helper's 25 s fly-in, held low while the basket is lowered, drunk from and raised, and back up
  during the 25 s fly-away, on the same ease-in-ease-out curve. The dip MUST bring speed to 60% and
  altitude to 70% of their cruise values.
- **FR-008**: Where an air drop overlaps a climb or a descent, the shown value MUST be the lower of
  the two effects, so that neither readout ever rises during a descent or jumps near a take-off or
  landing.
- **FR-009**: Speed MUST be shown rounded to the nearest 10 km/h and altitude to the nearest 10 m,
  using the visitor's locale for thousands separators, followed by the unit ("km/h", "m").
- **FR-010**: The readouts MUST NOT change the gift-bringer's position, movement, timing, gift
  counts, refreshment times or the 3D model's height on the map.
- **FR-011**: The readouts MUST update at least once per second of journey time shown, like the
  other live facts in the panel.
- **FR-012**: The readouts MUST be available to assistive technology as part of the panel's list of
  facts, each with its label.
- **FR-013**: The "Speed" and "Altitude" rows MUST sit right after "Arrives in" and before "Stops
  visited", in that order. A value that rounds to 0 reads "0 km/h" or "0 m".

### Key Entities

- **Flight readout**: the gift-bringer's speed (km/h) and altitude (m) at one instant of the
  journey; derived, never stored.
- **Flight part**: a stretch of flying from one take-off to the next landing (a delivery stop or a
  pit stop); has a length, a flying time, a cruise speed and a cruise altitude.
- **Air drop**: an existing in-flight refreshment (specs/016) whose phases shape the dip.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At any instant while the gift-bringer is on the way, the summary panel shows both a
  speed and an altitude value.
- **SC-002**: For 100% of instants in the cruise phase of any leg, the shown speed is within 10 km/h
  of the leg's path length divided by its flying time (without time parked at a pit stop).
- **SC-003**: For 100% of instants while parked (at a stop or a pit stop), both readouts are 0.
- **SC-004**: On every flight part of 30 seconds or longer, sampled every second, no readout changes
  by more than 20% of its cruise value from one second to the next.
- **SC-005**: Adding the readouts changes no existing journey fact (position, heading, next stop,
  gifts, refreshments) for any instant.
- **SC-006**: The frame rate of both map views stays within the existing targets (60 fps laptop,
  30 fps mid-range phone).

## Assumptions

- The altitude is invented for the story; it is height above the ground, not above sea level, and is
  not tied to terrain.
- The shown speed during the ramps is a storytelling value: the map keeps the even per-leg movement
  it has today (the user chose to show ramps in the readout only).
- The ramps are the same for Santa and Ježíšek.
- Metric units only; no unit switch.
- Labels are in English, like the rest of the panel.
- The summary panel updates once per second today; the readouts reuse that rhythm.
