# Feature Specification: Ježíšek Mode – Choose Between Santa and the Czech Christ Child

**Feature Branch**: `012-jezisek-mode`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "new feature: As a user, I want to be able to choose whether I am observing Santa on sleigh or baby Jesus (jezisek in Czech). The jezisek can probably throw gifts as santa does, but he does not have sleigh, etc. The path of jezisek also should be in different themed style, then for santa is. Jezisek is son of god, so it should be appropriate. You will implement everything on your own - I am awailable for the grilling at the beginnign. Use speckit skills, including analyze and converge. After implementation is done, create PR, wait for tests to pass and then merge and delete branch. Grill me now, if you wannt"

**Today (baseline)**: The app shows one gift-bringer: Santa. In the 3D globe he sits on a built
red-and-gold sleigh pulled by nine reindeer (Rudolph's nose glows), with a sack of gifts behind
him; in the 2D map he is a flat top-down sleigh picture. He leaves the North Pole, reaches every
stop around its local midnight (night of 24 to 25 December) and returns to the North Pole. The
flown path is a string of twinkling multicolour Christmas lights. Visited cities carry wrapped
gift boxes; gifts drop from the sleigh in 3D. Sleigh bells play (sound on by default, a speaker
button turns it off). The interface is red, green and gold with holly decoration and snowfall.
All texts name Santa.

**Decisions (2026-12-07, from the user)**:

- **Look**: Ježíšek is shown as a small **child in light**: a child figure in a white robe with
  golden hair and a soft halo, wrapped in a warm golden glow, floating on a small cloud, with
  **two small angels** flying beside him. Gentle and respectful, never a cartoon or a joke. In
  the 2D map a matching flat picture (child with halo on a cloud, seen from above) is shown.
- **Timing**: Czech tradition brings gifts on **Christmas Eve in the evening**. Ježíšek follows the
  same route, but reaches each stop around **18:00 local time on 24 December** instead of
  midnight. The countdown, times and all journey phases follow his schedule.
- **Trail**: the flown path is a **golden stardust** trail: a soft glowing white-gold ribbon with
  small twinkling sparkles drifting along it, like a comet tail of stardust.
- **Chooser**: a **toggle** with the other map controls (and in the status view) switches between
  Santa and Ježíšek at any time; the choice is remembered. **Default: Santa.**
- **Gifts**: as for Santa, wrapped gifts stand on visited cities and gifts float down from him in
  3D, but in a **softer look**: white, cream and gold wrapping with a gentle glow.
- **Sound**: a **little silver bell** (Czech tradition: the bell rings when Ježíšek has come)
  replaces the sleigh bells. (The user also chose to keep carols; carols were removed from the app
  by feature 008, so there are none to keep.)
- **Naming**: the interface uses the Czech name **"Ježíšek"** wherever it names the gift-bringer,
  with a short About line explaining he is the Czech Christmas gift-bringer, the Christ Child.
- **Theme**: when Ježíšek is chosen the interface switches to a **gentle sacral theme**: deep
  night-blue, white and gold, with star ornaments instead of holly. Snowfall stays.

## Clarifications

### Session 2026-12-07

The user asked for no further questions after the interview. These were resolved with the
recommended option and recorded here.

- Q: Where does Ježíšek start and end his journey? → A: In **Bethlehem**, the birthplace of
  Jesus. Before the journey the app shows "Ježíšek is getting ready in Bethlehem"; after it,
  "Ježíšek is back home in Bethlehem". He flies from Bethlehem to the first stop and back from the
  last stop, with the same take-off and return flight durations as Santa.
- Q: How exactly is "around 18:00 local time" defined? → A: Every one of Ježíšek's times is
  Santa's time **exactly 6 hours earlier**: departure, every arrival, every take-off and the
  return. The stop order, dwell times and flight durations are the same as Santa's.
- Q: Does the choice change the gift counter? → A: No. The same total (the world population
  figure) is delivered in the same way (half at stops, half in flight over land), on Ježíšek's
  schedule (see the Bethlehem legs answer below).
- Q: When does the little bell ring? → A: While Ježíšek flies, a soft single ring now and then
  (a calm, slow pattern, never a trot); when he arrives at a stop, the bell rings clearly a few
  times, then stays quiet while he is there. Volume follows the camera distance exactly as the
  sleigh bells do, and the speaker button and its remembered setting apply unchanged.
- Q: What do the speaker button and the About credits call the sound for Ježíšek? → A: "Bell":
  the button reads "Bell on" / "Bell off"; the About panel credits the bell recording.
- Q: Does the choice affect a visitor who already saved preferences? → A: No. A missing or
  unreadable saved choice means Santa, so returning visitors see exactly what they saw before.
- Q: What does the "Behind Santa" chase camera become? → A: It follows whoever is chosen; its
  label becomes "Behind Ježíšek". "Follow Santa" likewise becomes "Follow Ježíšek".
- Q: Does switching the gift-bringer reset the camera or view? → A: No. The current view (2D or
  3D), follow mode, zoom and preview time are kept; only the gift-bringer, his position on his own
  schedule, the trail, gifts, sound, texts and theme change.
- Q: What do the angels look like? → A: Small, simple figures in white robes with soft white
  wings and gold halos, flying a little behind and to each side of the child, gently beating their
  wings. Same stylised, built-in, toy-like look as the sleigh team, no downloaded models.
- Q: Does the app's own name, tab title or tab icon change with Ježíšek? → A: No. The app stays
  "Santa Observer" with its Santa hat tab icon; only texts that name the gift-bringer change.
- Q: What form does the gift-bringer toggle take? → A: A two-option switch labelled "Santa" and
  "Ježíšek" (one press selects one option, the chosen option is visibly marked and announced as
  selected), grouped under the accessible name "Gift-bringer".
- Q: How often does the little bell ring? → A: While flying: one soft ring every 4 to 7 seconds
  (seeded variation). On arrival: 3 clear strikes about 0.4 seconds apart; if arrivals follow each
  other closely, a new arrival ring starts no sooner than 8 seconds after the previous one began.
  Nothing rings while he stays at a stop after the arrival ring.
- Q: How strong is Ježíšek's glow? → A: A soft halo of warm light around the group, at most about
  twice the group's size on screen, never hiding the map or lighting the ground; under low quality
  it becomes a simple still glow.
- Q: Where does the bell sound come from? → A: A short small-hand-bell clip synthesised for this
  app (no download), dedicated CC0 and credited in the About panel like the sleigh bells.
- Q: Does Ježíšek drop gifts on his flights from and back to Bethlehem? → A: No. Those two legs
  differ from Santa's North Pole legs and the route data holds land data only for Santa's, so he
  drops no gifts in flight there; the in-flight share is spread over the other legs instead and
  the night's total is unchanged.
- Q: What is out of scope? → A: Route data, stop selection, the gift total and how it is spread,
  camera behaviour, snowfall and the map backgrounds are unchanged. No other gift-bringers, no
  translation of the interface into Czech beyond the name "Ježíšek".

## User Scenarios & Testing _(mandatory)_

### User Story 1 – Choose who to observe (Priority: P1)

A visitor opens the app and sees Santa as today. They press the gift-bringer toggle and choose
Ježíšek. The globe or map now shows Ježíšek at his own position on his evening schedule; all
texts say "Ježíšek". After a reload the app still shows Ježíšek. Pressing the toggle again
returns to Santa.

**Why this priority**: without the choice there is no feature; everything else depends on it.

**Independent Test**: on a first visit, check Santa is shown; press the toggle; check the
gift-bringer, his position and the texts change to Ježíšek; reload; check Ježíšek is still shown;
press the toggle; check Santa returns.

**Acceptance Scenarios**:

1. **Given** a first visit, **Then** Santa is shown, exactly as before this feature.
2. **Given** Santa is shown, **When** the visitor chooses Ježíšek with the toggle, **Then**
   Ježíšek replaces Santa in the current view without a reload, and the view, follow mode and
   preview time are kept.
3. **Given** Ježíšek is chosen, **When** the visitor reloads the page, **Then** Ježíšek is still
   shown.
4. **Given** Ježíšek is chosen, **Then** every text that named Santa (headlines, buttons,
   stop details, My location, status view, About, notices) names Ježíšek instead.
5. **Given** the toggle, **Then** it is reachable by keyboard, has an accessible name and clearly
   shows which gift-bringer is chosen.
6. **Given** the status view (no map possible), **Then** the toggle is shown there too and
   switches the texts and times.

---

### User Story 2 – Ježíšek on his own evening schedule (Priority: P1)

A visitor who chose Ježíšek sees him reach each stop around 18:00 local time on Christmas Eve:
6 hours before Santa would. He starts in Bethlehem and returns there at the end.

**Why this priority**: the evening visit is what makes Ježíšek different from Santa in the Czech
tradition; wrong times would make the feature wrong.

**Independent Test**: at a fixed preview instant, compare Santa's and Ježíšek's states: Ježíšek's
stop and position at instant T equal Santa's at T + 6 hours, except on his flights from and back
to Bethlehem.

**Acceptance Scenarios**:

1. **Given** Ježíšek is chosen and it is before his departure, **Then** the countdown counts down
   to his departure (6 hours earlier than Santa's) and says he is getting ready in Bethlehem.
2. **Given** Ježíšek is chosen, **When** he reaches a stop, **Then** the stop's arrival time shown
   is 6 hours earlier than Santa's for that stop (around 18:00 local on 24 December).
3. **Given** a moment between Ježíšek's return and Santa's return, **When** the visitor switches
   between the two, **Then** Ježíšek is shown back home in Bethlehem with the full gift total,
   while Santa is still on his way.
4. **Given** My location is set, **Then** "Ježíšek arrives / visited" shows his time for that
   stop.
5. **Given** the preview controls, **Then** the preview plays Ježíšek's night (from his departure
   to his return) when he is chosen.

---

### User Story 3 – A respectful child in light (Priority: P1)

A visitor following Ježíšek in the 3D globe sees a small child in a white robe with golden hair
and a halo, softly glowing, floating on a little cloud, with two small angels beside him. Gifts
float down from him. In the 2D map a matching flat picture is shown.

**Why this priority**: the user explicitly asked for an appropriate depiction of the Son of God;
it is what the visitor looks at most.

**Independent Test**: open the 3D globe zoomed in on Ježíšek at a fixed instant. Check the child,
robe, halo, glow, cloud and two angels are recognisable from front, side and rear; no sleigh and
no reindeer are shown. Switch to 2D and check the flat picture.

**Acceptance Scenarios**:

1. **Given** the 3D globe zoomed in on Ježíšek, **Then** a child figure in a white robe with
   golden hair and a gold halo floats on a small white cloud, surrounded by a soft warm glow.
2. **Given** the same view, **Then** two small angels with white wings and gold halos fly beside
   him, gently beating their wings.
3. **Given** the same view, **Then** no sleigh, reindeer, reins or gift sack is shown.
4. **Given** Ježíšek flies and turns, **Then** the child, cloud and angels move as one group,
   facing the direction of travel, with a gentle floating motion.
5. **Given** Ježíšek flies over land or is at a stop, **Then** gifts in his soft wrapping float
   down from him, in the same amounts and at the same moments as Santa's falling gifts.
6. **Given** the 2D map, **Then** a flat picture of the child with a halo on a cloud, seen from
   above, marks his position, pointing in the direction of travel.
7. **Given** the 3D figure cannot be built, **Then** the flat picture is shown on the globe
   instead, as for Santa.

---

### User Story 4 – A golden stardust trail and soft gifts (Priority: P2)

The path Ježíšek has flown glows as a soft white-gold ribbon with twinkling sparkles; each
visited city carries a gift in white, cream and gold wrapping.

**Why this priority**: it makes Ježíšek's journey look distinct and calm, but the journey is
readable without it.

**Independent Test**: at a fixed instant part-way through his night, check in each view that the
flown path is a white-gold glowing ribbon with sparkles (no multicolour bulbs) and that visited
cities show gifts in white, cream and gold. With reduced motion, the sparkles stay still.

**Acceptance Scenarios**:

1. **Given** Ježíšek has flown part of the route, **Then** the flown path in both views is a soft
   glowing white-gold ribbon with small sparkles along it, covering exactly the same path that
   Santa's lights would cover for the same progress.
2. **Given** normal motion, **Then** the sparkles twinkle and drift along the ribbon towards
   Ježíšek.
3. **Given** reduced motion or low quality, **Then** the ribbon and sparkles are drawn still.
4. **Given** visited cities, **Then** each shows a wrapped gift in white, cream or gold wrapping
   with a gold or white ribbon (2D picture, 3D box), with the same arrival pop rules as Santa's.

---

### User Story 5 – Little bell and a gentle sacral theme (Priority: P2)

With Ježíšek chosen, a little silver bell rings softly while he flies and clearly when he arrives
at a stop. The interface turns night-blue, white and gold with star ornaments.

**Why this priority**: it completes the mood; the feature works without it.

**Independent Test**: choose Ježíšek; check the panels use the night-blue, white and gold palette
with star ornaments and no holly; with sound on, check the bell (not sleigh bells) plays and the
speaker button reads "Bell on". Switch back to Santa: red, green and gold with holly and sleigh
bells return.

**Acceptance Scenarios**:

1. **Given** Ježíšek is chosen and sound is on, **When** he flies, **Then** a soft little bell
   rings now and then; sleigh bells do not play.
2. **Given** the same, **When** he arrives at a stop, **Then** the bell rings clearly a few times.
3. **Given** sound is off, **Then** no bell plays, and the setting is the same one Santa uses.
4. **Given** Ježíšek is chosen, **Then** every screen uses the night-blue, white and gold palette
   with star ornaments instead of holly, and the festive heading typeface stays.
5. **Given** the sacral theme, **Then** all text meets WCAG AA contrast and every control keeps a
   visible keyboard focus.

### Edge Cases

- **Switching mid-journey**: the new gift-bringer is shown at his own position for the current
  instant; visited gifts, the trail and the counter jump to his state without a burst of pops.
- **One is done, the other not**: between Ježíšek's return and Santa's (and between Ježíšek's
  departure and Santa's) the two show different phases; each screen (countdown, live, summary)
  follows the chosen one.
- **Season boundaries**: Ježíšek's departure is 6 hours earlier, still on 24 December UTC for the
  whole route; the season year logic is unchanged.
- **First leg and return leg**: Ježíšek's first leg starts in Bethlehem and his last leg ends
  there; turns and take-off follow the same rules as Santa's legs.
- **Preview mode**: the preview's time range follows the chosen gift-bringer; switching during a
  preview keeps the same time elapsed since departure, so the new gift-bringer is shown at the
  same point of his own night.
- **Reduced motion / low quality**: angels do not beat their wings, no floating motion, sparkles
  still, gifts appear without pops, fewer gifts float down (as for Santa).
- **WebGL context loss and restore** (specs/010): Ježíšek, the angels, the gifts and the trail come
  back after a restore.
- **Older saved preferences**: no saved choice means Santa.
- **Sound starting**: browsers allow sound only after a user interaction; pressing the toggle
  counts as one, as any button does today.

## Requirements _(mandatory)_

### Functional Requirements

**Choosing the gift-bringer**

- **FR-001**: The app MUST offer two gift-bringers, Santa and Ježíšek, and a toggle to switch
  between them at any time, placed with the other map controls and in the status view.
- **FR-002**: The choice MUST be remembered between visits with the other view preferences. A
  first visit, or saved preferences without a valid choice, MUST show Santa.
- **FR-003**: Switching MUST take effect without a reload and MUST keep the current view (2D or
  3D), follow and chase modes, map background, sound and snowfall settings and the camera.
- **FR-004**: The toggle MUST be a two-option switch ("Santa" / "Ježíšek") grouped under the
  accessible name "Gift-bringer", keyboard-operable, with the chosen option visibly marked and
  announced as selected, and a visible focus. The app's name, tab title and tab icon do not
  change.

**Schedule**

- **FR-005**: Ježíšek's departure, every arrival, every take-off from a stop and his return MUST be
  exactly 6 hours earlier than Santa's for the same season year. Stop order, dwell time, flight
  durations, the gift total and the stop gifts MUST be the same as Santa's; in-flight gifts are
  dropped over land on every leg except his flights from and back to Bethlehem.
- **FR-006**: Ježíšek's home MUST be Bethlehem (about 31.705° N, 35.202° E): he starts there
  before departure, flies from there to the first stop, flies back there after the last stop, and
  is shown there after his return. Santa's home stays the North Pole.
- **FR-007**: Every time-based screen and text (countdown, live info panel, stop details, My
  location, summary, status view, preview range) MUST follow the chosen gift-bringer's schedule.
- **FR-008**: The journey state for either gift-bringer MUST remain a pure function of the route,
  the chosen gift-bringer and the instant.

**Appearance in the views**

- **FR-009**: In the 3D globe, Ježíšek MUST be shown as a child figure in a white robe with golden
  hair and a gold halo, on a small white cloud, with a soft warm glow, and two small angels (white
  robes, white wings, gold halos) beside him. No sleigh, reindeer, reins or sack. The glow is a
  soft warm halo at most about twice the group's on-screen size; it never hides the map or lights
  the ground, and under low quality it is a simple still glow.
- **FR-010**: The depiction MUST be respectful: calm, dignified, no comic features, no
  exaggerated proportions beyond a gentle stylised look.
- **FR-011**: The group MUST move as one, face the direction of travel and follow the same
  placement, size and turning rules as the sleigh team, with a gentle floating motion; angels
  MUST gently beat their wings. Under reduced motion or low quality the figures stay still in
  their poses.
- **FR-012**: In the 2D map, and in the globe until (or unless) the 3D figure is ready, Ježíšek
  MUST be shown as a flat picture of a child with a halo on a cloud seen from above, pointing in
  the direction of travel.
- **FR-013**: Gifts MUST float down from Ježíšek in 3D in the same amounts and at the same moments
  as Santa's falling gifts, wrapped in white, cream and gold. The 2D map shows no falling gifts
  (as for Santa).
- **FR-014**: Visited cities MUST show gifts in a soft palette of at least three wrappings (white,
  cream and gold, with gold or white ribbon), following all existing visited-gift rules (2D
  picture, 3D box, colour fixed by the stop's place in the route, pop rules).
- **FR-015**: The flown path MUST be drawn as a golden stardust trail in both views: a soft
  glowing white-gold ribbon with small sparkles along it, covering exactly the same path and
  display limits as Santa's trail. With normal motion the sparkles twinkle and drift towards
  Ježíšek; under reduced motion or low quality they are still. It MUST stay visible on both the
  night map and the satellite map.

**Sound**

- **FR-016**: With Ježíšek chosen and sound on, a little bell MUST play instead of the sleigh
  bells: one soft ring every 4 to 7 seconds (seeded variation) while he flies, 3 clear strikes
  about 0.4 seconds apart on each arrival at a stop (a new arrival ring starts no sooner than 8
  seconds after the previous one began), quiet while he stays. Volume, the first-interaction rule, pausing in a hidden
  tab and the speaker setting MUST work as for the sleigh bells.
- **FR-017**: The bell sound MUST be a short clip that is public domain or CC0 (a clip synthesised
  for this app and dedicated CC0 qualifies), credited in the About panel. The speaker button MUST read "Bell on" / "Bell off" when Ježíšek is chosen.

**Texts and theme**

- **FR-018**: Every interface text that names the gift-bringer MUST use "Santa" or "Ježíšek"
  according to the choice, and the home place "North Pole" or "Bethlehem" accordingly.
- **FR-019**: The About panel MUST explain in one or two sentences that Ježíšek is the Czech
  Christmas gift-bringer, the Christ Child, who brings gifts on Christmas Eve evening.
- **FR-020**: With Ježíšek chosen, the interface MUST use a night-blue, white and gold palette
  with star ornaments instead of holly on every screen; the festive heading typeface and the
  snowfall stay. Switching back restores the red, green and gold theme.
- **FR-021**: Both themes MUST meet WCAG AA contrast for all text and keep a visible keyboard
  focus on every control.

**General**

- **FR-022**: Santa's mode MUST look, sound and behave exactly as before this feature.
- **FR-023**: The app MUST keep its frame-rate targets (60 fps on a recent laptop, at least 30 fps
  on a mid-range phone) in both modes and MUST recover all of Ježíšek's content after a WebGL
  context loss and restore.
- **FR-024**: Ježíšek's figures MUST be built in the app from simple shapes (no downloaded
  models); new assets (bell recording, pictures) MUST have licences compatible with self-hosted
  use and be credited where credit is due.

### Key Entities

- **Gift-bringer**: Santa or Ježíšek. Attributes: name shown in texts, home place (name and
  position), schedule shift relative to the route's midnight times (0 or 6 hours earlier),
  figure, trail style, gift palette, sound and interface theme.
- **View preferences**: gain one field, the chosen gift-bringer (default Santa).
- **Journey state**: unchanged in shape; now computed for a route, a gift-bringer and an instant.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For any instant between his first arrival and his last departure, Ježíšek's last and
  next stop and his position equal Santa's at the instant 6 hours later (checked at sampled
  instants across the whole night); his gift count never decreases and ends at exactly the same
  total as Santa's.
- **SC-002**: Switching the gift-bringer updates the figure, trail, gifts, texts, sound and theme
  within one second, without a reload and without changing the camera.
- **SC-003**: The choice survives a reload in 100% of tries; first visits show Santa.
- **SC-004**: In a zoomed-in 3D view an observer can identify the child, halo, cloud and two
  angels, and sees no sleigh or reindeer, in all 3 of 3 checks (front, side, rear).
- **SC-005**: With normal motion the stardust trail visibly changes at least twice a second; with
  reduced motion it does not change at all over 5 seconds.
- **SC-006**: Every screen names the chosen gift-bringer and uses the matching theme; no screen
  shows "Santa" while Ježíšek is chosen, or the reverse.
- **SC-007**: All text in both themes passes WCAG AA contrast checks.
- **SC-008**: Frame rate in Ježíšek's mode meets the existing targets.
- **SC-009**: All existing automated checks (unit, end-to-end, accessibility, licence and
  vulnerability checks) pass, with Santa's existing behaviour unchanged.

## Assumptions

- "Around 18:00 local" is realised as a uniform 6-hour shift of Santa's schedule (Santa reaches
  stops around local midnight), which keeps the order and pace of the journey identical.
- Bethlehem is used as Ježíšek's home because it is his birthplace; it is shown by name only,
  with no other religious or political content.
- The child, cloud and angels are built from simple shapes in the same stylised look as the
  sleigh team, sized by the existing sleigh-team size rules.
- The bell is one short synthesised clip of a small hand bell, repeated by the app; tests can inject a
  seeded random source, as for the sleigh bells.
- The interface stays in English; only the gift-bringer's name is Czech.
- No new server-side service is needed; this is a browser-only change plus shared journey logic.
