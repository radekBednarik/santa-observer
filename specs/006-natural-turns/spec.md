# Feature Specification: Natural Turns Between Stops

**Feature Branch**: `006-natural-turns`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "AS a user, I want to see, that Santa is turning naturally, not sudden "switch", when he arrives to destination A and then is going to destination B. Basically, now he arrives at destination and suddenly switches direction to continue in different direction. It looks unnatural."

**Today (baseline)**: Santa flies a straight great-circle line to each stop, facing it. The moment
he lands, his facing direction jumps in one frame to the direction of the next stop and stays
there for the whole 20 s stop; he then takes off along a straight line to the next stop. On
landing at the North Pole at the end of the night, his facing direction jumps to north. In the
preview, jumping to another time makes Santa's facing direction jump too. The chase camera
("Behind Santa", specs/005) follows these jumps with its own rate limit.

**Decisions (2026-12-06, from the user)**:

- Santa follows a **rounded flight path** with a **departure arc**: he lands straight onto the
  stop, stays parked facing the direction he arrived from, and on take-off continues forward and
  swings in a smooth arc onto the course towards the next stop, like an aircraft. The drawn
  travelled path shows the arc.
- Arc size **scales with the leg**: the arc takes a small fraction of the leg, with an upper size
  limit, so short hops get tight arcs and long legs gentle ones. The arc never overshoots or
  misses the next stop.
- Turn speed depends on the **turn angle**: small course changes are short, large ones (up to a
  U-turn) take longer, within a cap.
- The 3D sleigh **banks** (leans into the turn) while turning: subtle, at most about 15°, in
  proportion to how sharply it is turning, and levels out when flying straight.
- Landing at the North Pole no longer snaps Santa to face north.
- In the preview, a **time jump** still moves Santa instantly to his new position, but his facing
  direction rotates smoothly to the new direction over a short moment (display only).
- Stops, arrival times, stop duration, gift counts and the time the night ends are **unchanged**.

**Decision (2026-12-06, during analysis)**: some hops are only 5-12 s of flight between stops a
few kilometres apart. An arc there would have to swing round in under a second, which is the snap
this feature removes. For a hop too short to turn on the arc at a natural rate, Santa instead
**pivots smoothly in place during the last seconds of the stop** (at a capped turn rate) and then
flies straight. All other legs use the departure arc.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Santa turns smoothly after a stop (Priority: P1)

A visitor watches Santa land at a stop and leave for the next one. Santa lands facing the way he
came, stays parked while delivering, then takes off forward and curves around onto the new
direction. At no point does the sleigh team flip direction from one moment to the next.

**Why this priority**: This is the request: the instant switch at each stop looks unnatural.

**Independent Test**: Using the preview at a fixed time just before, during and after a stop where
the course changes sharply, step time in small increments and confirm the facing direction never
changes by more than a small amount between neighbouring instants, and that the travelled path
shows a curve after the stop.

**Acceptance Scenarios**:

1. **Given** Santa is flying towards stop A, **When** he lands on A, **Then** his facing direction
   stays the same as it was on the final approach (no jump).
2. **Given** Santa is parked at stop A and the next hop is long enough for an arc, **When** time
   passes during the stop, **Then** his position and facing direction stay the same.
3. **Given** Santa takes off from A towards B in a different direction, **When** he starts flying,
   **Then** he first moves forward in his arrival direction and then curves smoothly until he
   faces B, after which he flies a straight course to B.
4. **Given** the course to B is almost the reverse of the arrival direction (U-turn), **When** he
   departs, **Then** he turns around in a smooth arc, not by flipping in place.
5. **Given** the course to B is the same as the arrival direction, **When** he departs, **Then**
   there is no visible arc and he flies straight on.
6. **Given** any instant during the flight from A to B, **When** the visitor looks at Santa,
   **Then** he faces the direction he is moving in (along the arc, then along the straight
   course).
7. **Given** Santa is still on the arc, **When** the visitor looks at the travelled path, **Then**
   the line ends exactly at Santa and shows the curved part he has flown.

---

### User Story 2 - The 3D sleigh leans into turns (Priority: P2)

A visitor follows Santa on the 3D globe, possibly with "Behind Santa" on. As he swings onto a new
course after a stop, the sleigh team banks into the turn and levels out once the turn is done.

**Why this priority**: Adds realism on top of the smooth turn; not needed for the turn itself to
stop looking broken.

**Independent Test**: On the 3D globe at a fixed time in the middle of a departure arc, confirm the
sleigh is tilted towards the inside of the turn by no more than about 15°; at a fixed time on a
straight stretch or while parked, confirm it is level.

**Acceptance Scenarios**:

1. **Given** Santa is on a departure arc turning right, **When** the visitor looks at the 3D
   sleigh, **Then** it leans to the right; turning left, it leans to the left.
2. **Given** a sharper turn, **When** compared with a gentle one, **Then** the lean is larger, but
   never more than about 15°.
3. **Given** Santa is parked, on a straight course, or at the North Pole, **When** the visitor
   looks at the 3D sleigh, **Then** it is level.
4. **Given** the arc starts or ends, **When** the lean changes, **Then** it builds up and fades out
   smoothly instead of switching on or off.

---

### User Story 3 - No snaps at the end of the night or on time jumps (Priority: P3)

A visitor watches Santa land at the North Pole at the end of the night, or uses the preview to
jump to another time. Santa never flips direction abruptly.

**Why this priority**: Covers the remaining direction snaps the visitor can see; less frequent
than the stops.

**Independent Test**: Step time across the landing at the North Pole and confirm the facing
direction does not change at the landing; in the preview, jump to a time with a very different
direction and confirm Santa's position changes at once while his facing direction rotates over a
short moment.

**Acceptance Scenarios**:

1. **Given** Santa is on the final approach to the North Pole, **When** he lands, **Then** he keeps
   the facing direction he arrived with.
2. **Given** the preview, **When** the visitor jumps to another time, **Then** Santa appears at
   the new position immediately and his facing direction turns smoothly to the new direction
   within about half a second, the short way round.
3. **Given** live or preview playback without jumps, **When** Santa flies, **Then** the shown
   facing direction matches the computed direction (no visible lag behind the arc).

---

### Edge Cases

- **Very short legs** (stops a few kilometres apart): the arc shrinks with the leg; Santa still
  ends exactly on the next stop and never loops past it.
- **Very short flight times** (hops of a few seconds): no arc; Santa pivots smoothly in place at
  the end of the stop, at no more than the capped turn rate, and departs straight (FR-015).
- **U-turns** (next stop behind him): the arc turns through about 180° the short way, choosing a
  consistent side, and still reaches the next stop.
- **No turn** (next stop straight ahead): no arc; the path stays a straight line.
- **First leg from the North Pole**: Santa has no arrival direction before the first leg, so he
  faces the first stop while waiting and departs straight; no arc.
- **Last leg to the North Pole**: departure arc from the last stop as usual; landing at the Pole
  keeps the arrival direction (the Pole has no "north" to face).
- **Antimeridian crossings** near a stop: the arc and the travelled line draw the short way, with
  no wrap-around line across the map.
- **Stops near the Poles**: arcs and facing direction stay correct where compass directions change
  quickly.
- **Two stops at the same place**: no arc; Santa keeps his facing direction.
- **Low frame rate or a paused tab**: because the turn depends only on time, coming back to the tab
  shows Santa at the right point on the arc; a large catch-up is treated like a time jump for the
  displayed direction.
- **Chase camera ("Behind Santa")**: follows the new smooth direction; it no longer has to make a
  sudden large turn after each stop.
- **2D map**: the 2D marker rotates along the arc the same way; banking is a 3D-only visual and is
  not shown on the flat marker (see FR-012).

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Santa's facing direction MUST change continuously over time across every arrival,
  stop and departure; it MUST NOT change by a visible jump between neighbouring instants, except
  when the visitor jumps in time (FR-010).
- **FR-002**: On arrival at a stop, Santa MUST keep the facing direction of his final approach,
  and MUST keep it unchanged while parked, except for the short-hop pivot (FR-015).
- **FR-003**: On departure, Santa's flight path MUST start in his arrival direction and curve
  smoothly onto a direct course to the next stop, then follow that course to the stop.
- **FR-004**: Throughout each flight, Santa's facing direction MUST match his direction of travel
  along the path.
- **FR-005**: The arc's size MUST scale with the leg's length, staying within a small fraction of
  the leg and below an upper size limit, and Santa MUST still arrive exactly on the next stop.
- **FR-006**: The turn duration MUST grow with the turn angle (small course changes quick, a
  U-turn the longest), within an upper limit, and the whole arc MUST finish well before Santa
  reaches the next stop.
- **FR-007**: Arrival times, stop duration, stop order, gift counts, journey phases and the end of
  the night MUST stay exactly as today.
- **FR-008**: The drawn travelled path MUST follow the same arcs Santa flies and MUST end exactly at
  Santa's current position.
- **FR-009**: On landing at the North Pole at the end of the night, Santa MUST keep his arrival
  facing direction instead of turning to face north.
- **FR-010**: When the visitor jumps in time in the preview (or the view catches up after a long
  pause), Santa's position MUST update immediately and his displayed facing direction MUST rotate
  smoothly, the short way round, to the new direction within about half a second.
- **FR-011**: The 3D sleigh MUST bank towards the inside of the turn in proportion to how sharply
  it is turning, at most about 15°, building up and fading out smoothly, and MUST be level when
  parked or flying straight.
- **FR-012**: The smooth turn (FR-001 to FR-010) MUST appear in both the 2D map and the 3D globe.
  Banking (FR-011) is 3D only: the 2D marker is a flat top-down symbol where a lean cannot be
  seen.
- **FR-013**: Santa's position, facing direction and bank MUST be the same for every visitor and
  every view at the same instant, apart from the display-only easing after time jumps (FR-010).
- **FR-014**: The chase camera ("Behind Santa") MUST follow the new smooth facing direction.
- **FR-015**: When a hop's flight is too short to make its turn on a departure arc at the capped
  turn rate, Santa MUST instead pivot smoothly in place at the end of the stop, at no more than
  the capped turn rate, finishing exactly at take-off, and then fly straight to the next stop.

### Key Entities

- **Leg**: the flight from one point (the North Pole or a stop) to the next, between take-off at
  the end of the stop and arrival. Now made of an optional departure arc followed by a straight
  course.
- **Departure arc**: the curved start of a leg that turns Santa from his arrival direction at the
  previous stop onto the course to the next stop. Defined by the turn angle and the leg's length.
- **Facing direction**: compass direction Santa points at; equal to his direction of travel in
  flight, held while parked.
- **Bank**: sideways lean of the 3D sleigh during a turn, derived from how sharply the path
  curves.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Over the whole night sampled once per second of journey time, Santa's facing
  direction never changes by more than 30° between neighbouring samples (today it changes by up
  to 180° at stops).
- **SC-002**: For every stop on the route, arrival time, stop duration and gift count are the same
  as before the change (100% match).
- **SC-003**: For every leg, Santa reaches the next stop exactly at its arrival time, and the
  departure arc is finished within the first quarter of the leg's flight time.
- **SC-004**: Throughout every flight, the facing direction stays within 2° of the direction of
  travel along the path.
- **SC-005**: The 3D sleigh's bank never exceeds 15° and is 0° while parked and on straight
  courses.
- **SC-006**: After a preview time jump, the displayed facing direction reaches the computed
  direction within 0.5 s.
- **SC-007**: The views keep their frame-rate targets (60 fps on a recent laptop, 30 fps on a
  mid-range phone) with the change in place.

## Assumptions

- The route data, stop list and timing rules stay as they are; only the shape of each leg's
  flight path and the facing direction change.
- Santa covers the slightly longer curved path in the same flight time, so his speed along a leg
  rises slightly; this is not visible to the visitor.
- The arc is centred on Santa's own path (he does not fly over the stop again); for an exact
  U-turn he turns to one fixed side (right), so the result is the same everywhere.
- The upcoming (not yet flown) part of the route, where drawn, keeps showing straight legs; only
  the travelled path shows the arc.
- "About half a second" for time-jump easing and "about 15°" for bank are tuning values the plan
  may adjust slightly; the success criteria use 0.5 s and 15°.
- Time jumps covered by FR-010 are any discontinuity of the shown time (preview controls, waking a
  paused tab, live/preview switch).
- The model still plays its existing animation during turns; only orientation (facing and bank)
  changes.
