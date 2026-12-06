# Feature Specification: Sleigh Bells Instead of Carols, and a Favicon

**Feature Branch**: `008-sleigh-bells`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Change request: Currently, there are carols playing, which user can mute. As a user, I do not want the carols, just jingle bells ringing in rhytm. I still want to be able to turn off/on the sound. Other sound characteristics, like volume depending on closeness to santa, etc, will stay the same. [...] Also increase the CI workflow timeout to 60 mins from current 20." Follow-up: "also create a appropriate favicon for the web app. It can be a santa hat, or something appropriate"

**Today (baseline)**: While Santa is out (in flight or at a stop) and sound is on, the app plays
three recorded carols in turn (Jingle Bells, O Tannenbaum, Good King Wenceslas). Volume follows the
camera's distance to Santa (louder when closer), changes smoothly, matches between 2D and 3D, uses
a fixed moderate level in the status view, pauses while the tab is hidden and starts only after the
first interaction. A speaker button turns sound on and off; the choice is saved. The About dialog
credits the three recordings. The browser tab shows no app icon. The CI job may run for 20 minutes.

**Decisions (2026-12-06, from the user)**:

- **Sound**: **sleigh bells** (the instrument: a harness of bells shaken in a beat, like reindeer
  trotting). No melody and no song.
- **Source**: one short **recorded** sleigh-bell shake that is public domain or CC0, credited in
  the About dialog. The app repeats it on a beat with slight natural variation, so it does not sound
  like a machine.
- **Rhythm follows Santa's motion**: a steady trot beat while Santa flies. While he is parked at a
  stop delivering gifts, the bells slow to a gentle, occasional jingle. When he departs, the trot
  picks back up.
- **Carols are removed fully**: the three carol recordings, their credits and carol-only code and
  tests are deleted.
- **Favicon**: a Santa hat icon for the browser tab, in the app's festive palette.
- **CI**: the CI job time limit rises from 20 to 60 minutes.

## Clarifications

### Session 2026-12-06

Resolved autonomously (the user asked not to be consulted after the interview); each answer is
the recommended option.

- Q: Should a visitor who turned the carols off find the bells off too? → A: Yes. The saved sound
  preference is kept as is; only what plays changes.
- Q: Where does the "slight natural variation" in the beat come from, given tests must be
  deterministic? → A: From a seeded pseudo-random source that tests can inject, so the same seed
  gives the same shakes.
- Q: What do the speaker button and the About credits call the sound? → A: "Sleigh bells": the
  button reads "Sleigh bells on" / "Sleigh bells off"; the About section is titled "Sleigh bells".
- Q: Which icons are needed beyond the tab icon? → A: A scalable Santa hat icon for the tab plus a
  180 x 180 pixel version for home-screen shortcuts (iOS). No web app manifest.

## Change 2026-12-06 (after merge of PR #8)

The user found the repeated single shake annoying over time and asked for a specific sample
instead: [Soft Jingle Bells 01](https://pixabay.com/sound-effects/film-special-effects-soft-jingle-bells-01-439600/)
by Dragon Studio (Pixabay Content License, downloaded by the user). Decision (user): **loop it
seamlessly**. This supersedes the sound decisions above:

- The 4.1 s clip (jingling on a 0.3 s pulse for about 2.5 s, then a tail) restarts every 2.4 s, so
  the pulse continues and the previous tail fades under the next copy: no gap, no doubled beat.
- In flight it plays at full level; parked at a stop the same loop plays at 40% (it is not
  restarted). Before departure, after return, when off or hidden: silent, as before.
- FR-002 now reads "public domain, CC0 or another licence allowing free use in the app", credited.
  FR-003/FR-004's shake rate, idle gaps and seeded variation no longer apply: the recording
  carries its own natural variation. SC-001 becomes "the loop plays without gaps in flight".
- The cut script, the seeded generator and the old WAV are removed. The debug field `shakes` is
  now `loops`; modes are `flying`, `parked`, `silent`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Hearing sleigh bells near Santa (Priority: P1)

A visitor follows Santa. After the first tap or click they hear sleigh bells ringing in a steady
trot, louder as the camera gets close to the sleigh. No carols play.

**Why this priority**: It is the change the user asked for.

**Independent Test**: With a fake audio output, run the journey in flight and check that bell
shakes are scheduled on a steady beat, that their volume follows camera distance as before, and
that no carol file is requested.

**Acceptance Scenarios**:

1. **Given** sound is on (default) and the visitor has not interacted, **When** the page loads,
   **Then** nothing plays and no browser error is shown. **When** they first tap, click or press a
   key while Santa is out, **Then** the sleigh bells start.
2. **Given** Santa is in flight and bells are playing, **When** time passes, **Then** shakes repeat
   on a steady beat (between 1.5 and 3 shakes per second) with small natural variation in timing
   and loudness.
3. **Given** bells are playing, **When** the camera moves closer to Santa, **Then** the bells get
   louder; **when** it moves away, **Then** they get quieter, on the same scale as the carols had.
4. **Given** bells are playing, **When** the visitor switches between 2D and 3D at the same place,
   **Then** the volume does not jump noticeably.
5. **Given** the app is running, **When** any sound plays, **Then** it is never a carol or melody.

---

### User Story 2 - The rhythm follows Santa's motion (Priority: P2)

While Santa is parked at a stop, the trot gives way to a soft, occasional jingle, as if the
reindeer were standing and shaking their harness. When he leaves, the trot resumes.

**Why this priority**: It makes the sound feel tied to what the visitor sees.

**Independent Test**: Drive the journey from flight into a stop and out again with an injected
clock and check the beat: steady in flight, sparse at the stop, steady again after departure.

**Acceptance Scenarios**:

1. **Given** Santa is in flight, **When** he arrives at a stop, **Then** within 1 s the steady trot
   ends and only occasional jingles sound (on average no more than one every 1.5 s).
2. **Given** Santa is at a stop, **When** he departs, **Then** within 1 s the steady trot resumes.
3. **Given** Santa is before departure or after his return, **Then** no bells sound.

---

### User Story 3 - Turning the sound off and on (Priority: P1)

The speaker button keeps working exactly as before, now for the bells.

**Independent Test**: Toggle the button while bells ring, reload, and check the state survives.

**Acceptance Scenarios**:

1. **Given** bells are ringing, **When** the visitor presses the speaker button, **Then** the bells
   stop within 0.5 s and the button shows sound is off. **When** they reload, **Then** it stays off.
2. **Given** sound is off, **When** they press the button again, **Then** the bells resume (if
   Santa is out) and the button shows sound is on.
3. The button's label and tooltip read "Sleigh bells on" / "Sleigh bells off", never "carols".
4. **Given** a visitor turned the carols off before this change, **When** they load the new
   version, **Then** sound is still off.

---

### User Story 4 - Recognisable browser tab (Priority: P3)

A visitor with many tabs open sees a Santa hat on the Santa Observer tab and on a bookmark or
home-screen shortcut.

**Independent Test**: Load the page and check the document declares an icon and that it loads.

**Acceptance Scenarios**:

1. **Given** the app is deployed at its base path, **When** the page loads, **Then** the browser
   shows a Santa hat icon in the tab, and the icon request succeeds.
2. **Given** a light or a dark browser theme, **Then** the hat is clearly visible at 16 x 16 pixels.

### Edge Cases

- **Bell recording fails to load or decode**: the app keeps working silently, with no error shown
  to the visitor and no retry storm.
- **Device without audio support**: the app works silently and the speaker button is hidden or
  disabled, as today.
- **Tab hidden**: bells pause and resume when the tab is visible again, if sound is on.
- **Status view (no map)**: bells use the fixed moderate level, as the carols did.
- **Preview / fast time**: in the preview outside Christmas, or when time jumps, the beat follows
  Santa's current phase; skipped time does not cause a burst of queued shakes.
- **Phone in silent mode / audio blocked permanently**: silent, no errors.
- **Very long sessions**: the beat keeps going for hours without drift, growing memory or clicks.

## Requirements *(mandatory)*

### Functional Requirements

**Sound**

- **FR-001**: The app MUST NOT ship or play any carol. All carol recordings and carol credits MUST
  be removed.
- **FR-002**: The app MUST ship one short sleigh-bell recording that is public domain or CC0,
  credited (title, author, source link, licence) in the About dialog and in a credits file next to
  the asset.
- **FR-003**: While Santa is in flight and sound plays, bell shakes MUST repeat on a steady beat of
  1.5 to 3 shakes per second, each varying slightly in timing (no more than 10% of the beat) and
  loudness, so the sound is not mechanical. The variation MUST come from a seeded pseudo-random
  source that tests can inject.
- **FR-004**: While Santa is at a stop, the bells MUST switch to occasional soft jingles (on average
  no more than one every 1.5 s, quieter than the trot). The switch either way MUST happen within
  1 s of the phase change.
- **FR-005**: Bells MUST sound only while Santa is between departure and return, sound is on, the
  visitor has interacted with the page and the page is visible (unchanged from the carols).

**Unchanged characteristics (carried over from specs/007)**

- **FR-006**: Volume MUST follow the camera's distance to Santa exactly as the carols did: the same
  curve, smoothing, 2D/3D matching and status-view level.
- **FR-007**: Sound MUST be on by default, start only at the first interaction, and the speaker
  button MUST turn it off and on, show its state for assistive technology and persist the choice.
  The saved preference from before this change MUST carry over. The button's wording MUST read
  "Sleigh bells on" / "Sleigh bells off".
- **FR-008**: Sound MUST pause while the page is hidden and resume when visible if sound is on.
- **FR-009**: Audio failures MUST NOT break the app or log uncaught errors.

**Favicon**

- **FR-010**: The app MUST declare a Santa hat favicon that loads correctly under the deployment
  base path and is legible at 16 x 16 pixels on light and dark browser chrome, plus a 180 x 180
  pixel version for home-screen shortcuts.

**Delivery**

- **FR-011**: The CI job's time limit MUST be 60 minutes.

### Key Entities

- **Bell rhythm**: the beat mode (trot, idle jingle, silent) derived from Santa's phase and the
  play conditions, plus the per-shake timing and loudness variation.
- **Sound preference**: on/off, saved with the other view preferences (unchanged).
- **Audio credit**: the single sleigh-bell recording's title, author, source and licence.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a full in-flight minute with sound on, 90 to 180 bell shakes sound and no carol or
  melody is heard or requested.
- **SC-002**: Volume at the closest follow distance is still at least 10 times the volume with the
  whole globe in view, and 2D and 3D volumes for the same view differ by no more than 10% of full
  volume.
- **SC-003**: Pressing the speaker button silences the bells within 0.5 s, and the choice survives a
  reload.
- **SC-004**: The beat changes from trot to idle jingle (and back) within 1 s of Santa arriving at
  (or leaving) a stop.
- **SC-005**: The shipped audio weighs less than 1 MB in total (the carols weighed several MB).
- **SC-006**: The tab shows the Santa hat icon on first load in all supported browsers, with no
  failed icon request.
- **SC-007**: No audio plays before the first interaction, and no console errors come from audio.
- **SC-008**: A CI run is allowed up to 60 minutes before it is cancelled.

## Assumptions

- A suitable CC0 or public-domain sleigh-bell recording is available from sources such as Wikimedia
  Commons or Freesound (CC0 filter). If only a longer recording exists, a single shake may be cut
  from it; the change is noted in the credits.
- The volume model, unlock handling, visibility handling and preference storage from specs/007 are
  kept and reused; only what is played changes.
- The beat is a fixed tempo while flying; it does not speed up or slow down with Santa's speed.
- The favicon is a hand-made SVG (with a PNG fallback where a browser or home-screen shortcut
  needs one), so no image licence is involved.
- The falling gifts and the world-sized gift count from specs/007 are unaffected.
