# Feature Specification: Believable Encounters and a Real Close-Up

**Feature Branch**: `025-encounter-realism`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "I want to address several issues reported by users: 1) when Ježíšek from
the parallel dimension encounter happens, the Santa team 3D model and the Ježíšek team 3D model are
not proportional in size. 2) Jets encounter: the contrails are static, basically cones, with no
animation appropriate for the motion of the jets. 3) The stork's and geese's wings have no wavy
animation: they just flap up and down and do not look realistic. 4) When the camera zooms on
encounters or on eggnog / cocoa drops and stops, it does not really zoom to the gift giver, it zooms
to the globe."

**Today (baseline)**: In the 3D view each gift-bringer is drawn the same length on screen, although
Santa's length includes nine reindeer: beside him, Ježíšek's head is about three times the size of
Santa's. The visiting Santa has no reindeer. Smoke trails are rigid cones and the jets hang still
beside the team. Bird wings are flat boards on one hinge. The automatic close-up magnifies the ground
four times, while the gift-bringer stays capped at 20 % of the shorter screen side.

**Decisions (2026-12-22, from the user's interview)**:

- **Visiting Ježíšek**: true to scale, heads match (about 0.35 of today's built size), placed close to
  the sleigh.
- **Visiting Santa**: true to scale with the **full team**; his sleigh is beside Ježíšek and the
  reindeer stretch ahead; the portal fits him and the camera frames both.
- **Jets**: smoke flows from the wingtips along the path actually flown (curving, widening, fading)
  and the jets weave and bank gently during the escort.
- **Close-up size**: about **50 %** of the shorter screen side for refreshments, about **35 to 40 %**
  for encounters so the visitors stay in view.
- **Map zoom during a close-up**: **one** level closer (was two).
- **Visitor input during a close-up**: the gift-bringer **stays large** until the event ends or
  following is turned off; the map zoom stays under the visitor's control.
- **Bird wings**: jointed, tapered and feathered; each beat rolls from shoulder to tip, the wing
  folds on the upstroke; the stork glides between beats, geese beat steadily and out of step.
- **Angels' wings** get the same rolling motion, calm as today.

## Clarifications

### Session 2026-12-22

Resolved by the agent with the recommended option (the user delegated all post-interview decisions).

- Q: "Heads match" exactly? → A: Within 10 %, the same ratio used in both directions.
- Q: What if the framed scene does not fit at 35 %, as with Santa's full team beside Ježíšek? → A: The
  scene fitting the screen wins; the watched gift-bringer is drawn as large as that allows, and never
  smaller than outside a close-up.
- Q: What does the camera centre on? → A: The middle of the scene in the air (gift-bringer plus helper,
  stand or visitor), not the ground point under it. The offset eases in and out with the close-up.
- Q: Do the existing close-up rules change? → A: No. It needs following on the globe, at least 15
  seconds left and no reduced-motion preference; the 2D map has no close-up.
- Q: What if the visitor zooms by hand while the gift-bringer is enlarged? → A: The gift-bringer grows
  and shrinks with the zoom as usual, starting from the enlarged size, within sensible limits.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The camera really zooms to the gift-bringer (Priority: P1)

A viewer following the gift-bringer on the globe sees an encounter or a drink start. The camera comes
closer to the gift-bringer: they grow into the clear subject of the picture, together with the
helper, stand or visitor, and return to normal size when it is over.

**Why this priority**: It affects every encounter and every refreshment, and decides whether the other
improvements can be seen at all.

**Independent Test**: Follow into an air drop and into an encounter; compare the gift-bringer's drawn
size before, during and after.

**Acceptance Scenarios**:

1. **Given** the camera follows on the globe, **When** a refreshment is in progress, **Then** the
   gift-bringer is drawn at about 50 % of the shorter screen side and the scene is centred.
2. **Given** the same, **When** an encounter is in progress, **Then** the gift-bringer is drawn at 35
   to 40 % and both they and the visitors are in view.
3. **Given** a close-up, **When** the event ends, **Then** size, framing and zoom ease back.
4. **Given** a close-up, **When** the viewer drags, turns or zooms, **Then** the gift-bringer stays
   enlarged until the event ends, and the map zoom is not changed automatically any more.
5. **Given** a close-up, **When** following is turned off, **Then** the size eases back to normal.
6. **Given** a pit stop, **When** the close-up is on, **Then** the stand beside the gift-bringer grows
   with them; other stands keep their normal size.

---

### User Story 2 - Two gift-bringers of matching size (Priority: P1)

When the portal opens, the visitor looks as if both belonged to one world: Ježíšek is a child-sized
figure beside Santa's sleigh; Santa arrives before Ježíšek with a full-size sleigh and all reindeer.

**Why this priority**: The first reported issue; the mismatch is obvious at a glance.

**Independent Test**: Compare head sizes of both figures in each direction of the encounter.

**Acceptance Scenarios**:

1. **Given** Santa meets Ježíšek, **Then** their heads differ in size by at most 10 % and Ježíšek floats
   close beside the sleigh.
2. **Given** Ježíšek meets Santa, **Then** the heads match likewise, Santa's sleigh is beside Ježíšek and
   nine galloping see-through reindeer are ahead of it.
3. **Given** either, **When** the visitor arrives or leaves, **Then** they emerge from and return into
   a portal large enough for them.

---

### User Story 3 - Smoke trails that follow the jets (Priority: P2)

The jets stream red and green smoke that bends where they turned, spreads and thins out behind them,
and the jets move gently in formation.

**Why this priority**: A reported issue limited to one kind of encounter.

**Independent Test**: Watch a jet escort through arrival, escort and departure.

**Acceptance Scenarios**:

1. **Given** a jet escort, **When** a jet has moved sideways, **Then** its trail is curved along the
   path it flew, starting at the wingtip.
2. **Given** any trail, **Then** it widens and fades to nothing towards its end, and its puffs drift
   away from the jet.
3. **Given** the escort, **Then** the jets weave and bank into their turns without coming near the
   gift-bringer.

---

### User Story 4 - Wings that beat like wings (Priority: P2)

The stork, the geese and the angels have shaped wings whose beat rolls from shoulder to tip.

**Why this priority**: A reported issue; visible in several encounters and, for angels, in the whole of
Ježíšek's journey.

**Independent Test**: Look at each flier at several moments of one wing beat.

**Acceptance Scenarios**:

1. **Given** a flying stork or goose, **Then** the wing tip lags the shoulder and the wing is curved,
   not straight, during a beat.
2. **Given** the upstroke, **Then** the wing is folded more than on the downstroke.
3. **Given** the stork, **Then** it glides on spread wings between groups of slow beats.
4. **Given** the geese, **Then** they do not beat in unison.
5. **Given** an angel in flight, **Then** the wings ripple calmly; at rest (stable, stand) they rest.

### Edge Cases

- **Reduced motion / low quality**: wings and trails are shown still in a natural pose; with reduced
  motion there is no automatic close-up.
- **Opening the app mid-event**: the scene shows at its correct state; trails are complete at once.
- **Sped-up preview**: trails follow the journey's own time, so their shape is the same.
- **Phone in portrait**: the whole scene of every encounter's act fits the screen's width.
- **Any camera direction and tilt**: the scene stays centred while the viewer turns around it.
- **Switching gift-bringer or view during an event**: the other journey's or view's own state applies.
- **Near the poles and the date line**: framing does not jump.

## Requirements _(mandatory)_

### Functional Requirements

**Close-up**

- **FR-001**: While following on the globe, a refreshment MUST enlarge the gift-bringer to about 50 % of
  the shorter screen side.
- **FR-002**: Likewise an encounter MUST enlarge the gift-bringer to 35 to 40 %, or as much as lets the
  whole scene of the act fit (Clarifications).
- **FR-003**: The automatic map zoom MUST be one level (was two), restored after the event unless the
  viewer took over the camera.
- **FR-004**: The camera MUST centre on the scene in the air, for any bearing and tilt.
- **FR-005**: Size, framing and zoom MUST change smoothly, in about two seconds, both ways.
- **FR-006**: After viewer input the enlarged size MUST stay until the event ends or following is turned
  off; it MUST respond to the viewer's zoom.
- **FR-007**: At a pit stop the current stand MUST be scaled with the gift-bringer; others MUST NOT.
- **FR-008**: The existing conditions for a close-up MUST stay as they are (Clarifications).

**Parallel world**

- **FR-009**: The visitor's head size MUST be within 10 % of the watched gift-bringer's, both ways.
- **FR-010**: The visiting Santa MUST come with nine galloping reindeer, see-through like the sleigh.
- **FR-011**: The visitor MUST emerge from and return into a portal sized for them, without overlapping
  the watched gift-bringer during the act.
- **FR-012**: The visiting Ježíšek's angels MUST beat their wings.

**Jets**

- **FR-013**: Smoke trails MUST follow the wingtips' flown path, widen, fade and drift backwards.
- **FR-014**: Jets MUST weave and bank during the escort, continuously with arrival and departure.
- **FR-015**: Trails MUST depend only on journey time, and stay red (left) and green (right).

**Wings**

- **FR-016**: Stork and goose wings MUST be tapered, feathered at the tip and bend smoothly along the
  span with the tip lagging the shoulder, folding more on the upstroke.
- **FR-017**: The stork MUST alternate beats and glides; geese MUST beat steadily, out of step.
- **FR-018**: Angels' wings MUST use the same rolling motion everywhere they beat, and rest otherwise.

**General**

- **FR-019**: With reduced motion or low quality, wings, trails and jets MUST be still; low
  quality alone does not turn the close-up off.
- **FR-020**: No new downloads; schedules, captions, sounds and the 2D map MUST stay unchanged.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On a 1440x900 screen the gift-bringer is at least 1.7 times as large during an encounter
  close-up as outside it at the same map zoom, and at least 2.2 times during a refreshment (scenes
  limited by the fitting rule excepted).
- **SC-002**: On the same screen the gift-bringer grows by a larger factor than the ground does during a
  close-up (same exception).
- **SC-003**: Head sizes in the parallel-world encounter differ by at most 10 % in both directions.
- **SC-004**: Every encounter's act fits within a 390x844 and a 1440x900 screen.
- **SC-005**: Screenshots of trails and wings at different moments show visibly different, curved shapes.
- **SC-006**: Drawing cost outside events does not grow noticeably (within measurement noise).

## Assumptions

- "Ducks" in the report are the V of geese.
- The 2D map shows flat icons without wings or trails in motion and has no automatic close-up, so it is
  out of scope (Constitution II: recorded here).
- Head size is the measure of proportion; toy-like styling stays.
- The close-up is automatic only; manual zooming outside events keeps today's size rules.
