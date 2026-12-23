# Feature Specification: Ambient Festive Music with Faint Bells

**Feature Branch**: `027-ambient-music`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "As a user, I want to have much better sound and music enjoyment of the app, especially for 3D globe mode. Currently, there is no music. Santa and Jezisek has their own very simple sounds, but these will get repetitive very quickly. So, my idea is, that there will be an ambient, festive music creating a pleasant sonic background and santa's jingle bells and jezisek bell chime will be only very faint and just complement the ambient music. The music must be good, professionaly created [...]"

**Today (baseline)**: No music. While Santa is out, a jingle-bell clip loops without a break, louder as
the camera comes closer. Ježíšek's little bell rings every 4 to 7 s in flight and three times on arrival.
One speaker button switches the bells and all effects.

**Decisions (2026-12-23, from the user)**:

- **Source**: finished recordings by human composers under free licences (CC0, public domain, CC BY,
  CC BY-NC), credited in About. Original ambient pieces: no carols, no lead vocals.
- **Tracks**: eight, chosen by the user by ear: Snowy Winter's Night, Frozen Star, Frost Waltz, Morning
  Frost, Midvinter, Christmas Vibes, Winter, Winter Days (about 24 minutes).
- **One playlist** for both gift-bringers.
- **When**: always (before, during and after the journey, every view), at a steady volume that does not
  depend on the zoom.
- **Controls**: a music button beside the speaker. Both on by default, remembered separately. A visitor
  who had turned sound off starts with music off too.
- **Bells**: faint, occasional phrases with pauses of 15 to 40 s, plus a light jingle on arrival and
  departure; Ježíšek's bell likewise. The same faint level when music is off.
- **Hidden tab**: music pauses and later continues from the same place.

## Clarifications

### Session 2026-12-23

Resolved autonomously after the interview (the user asked not to be consulted again); each answer is
the recommended option.

- Q: How do tracks follow one another? → A: In shuffled order, every track once per round, never the
  same one twice in a row, with a crossfade of about 5 s.
- Q: What happens to the other effects (encounters, refreshments)? → A: Unchanged, on the speaker button.
- Q: Do the bells ring while he is parked? → A: Only the arrival jingle, then quiet until he departs.
- Q: What if a track cannot be loaded? → A: The next one is tried; if none loads, the app stays silent
  without an error message and tries again when music is next turned on or the tab is shown again.
- Q: Should the how-to-use guide open again for everybody? → A: No; it only gains the new button.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pleasant music while watching (Priority: P1)

A visitor opens the app. After the first tap, click or key press, calm festive music fades in and keeps
playing, one piece flowing into the next, whether they watch the map, the globe or the countdown.

**Why this priority**: It is the heart of the request.

**Independent Test**: Open the app before departure, interact once and hear music; switch views and zoom;
the music goes on at the same level.

**Acceptance Scenarios**:

1. **Given** music is on and there was no interaction yet, **When** the page loads, **Then** no music
   file is requested and nothing plays. **When** the visitor first interacts, **Then** a track fades in.
2. **Given** music is playing, **When** the visitor zooms, switches 2D/3D or changes gift-bringer,
   **Then** the music continues undisturbed at the same level.
3. **Given** a track is about to end, **When** its last seconds play, **Then** another track fades in
   over it, without a silent gap.
4. **Given** the journey has not started or is over, **Then** music plays all the same.
5. **Given** music is playing, **When** the tab is hidden, **Then** it stops within a second, and on
   return it continues from the same place.

---

### User Story 2 - Turning music off and on (Priority: P1)

A visitor who wants quiet presses the music button. The bells and effects have their own button.

**Why this priority**: The user made the switch a condition for always-on music.

**Independent Test**: Toggle each button and reload; each choice holds on its own.

**Acceptance Scenarios**:

1. **Given** a first visit, **Then** the music button shows "on".
2. **Given** music is playing, **When** the button is pressed, **Then** the music fades out within a
   second and the bells and effects are unaffected. **When** pressed again, **Then** it continues from the
   same place.
3. **Given** music was turned off, **When** the page is reloaded, **Then** it stays off and no music file
   is requested.
4. **Given** a visitor saved "sound off" before this feature existed, **When** they return, **Then** both
   music and sound are off.
5. **Given** a 360 px wide phone, **Then** the button is reachable and covers no other control.

---

### User Story 3 - Bells that only complement (Priority: P2)

While following Santa or Ježíšek the visitor now and then hears a faint jingle or chime under the music.

**Why this priority**: The bells' repetition is the second half of the complaint.

**Independent Test**: Follow the gift-bringer for several minutes with a simulated audio clock and check
the pauses and levels.

**Acceptance Scenarios**:

1. **Given** he is in flight, **When** time passes, **Then** bells sound in phrases of at most 7 s with
   pauses of 15 to 40 s between them.
2. **Given** he arrives at or departs from a stop while being watched, **Then** a light jingle or chime
   sounds, but not within 15 s of the previous one (fast previews stay calm).
3. **Given** the closest camera, **Then** the bells are clearly quieter than the music.
4. **Given** music is off, **Then** the bells keep the same faint level.

---

### User Story 4 - Credit to the composers (Priority: P3)

A visitor who likes the music finds each title, composer, source and licence in About.

**Why this priority**: The licences require it.

**Independent Test**: Open About and compare the list with the shipped files.

**Acceptance Scenarios**:

1. **Given** About is open, **Then** all eight tracks are listed with composer, source link, licence link
   and what was changed.

### Edge Cases

- The browser cannot play audio at all: neither button is shown.
- The browser refuses to start music on a gesture: the next gesture tries again.
- Music is turned off or the tab hidden while a track is loading or crossfading: nothing starts, and on
  return exactly one track plays.
- A track's file is missing or broken: the next one plays.
- The phone's audio is interrupted (a call): the next return to the tab or gesture brings it back.
- Slow network: the app never waits for music; if the next track is late, it fades in when it arrives.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST play the eight chosen recordings as background music in every view and phase.
- **FR-002**: Music MUST start only after a visitor's interaction, and only while music is on and the page
  is visible.
- **FR-003**: Music volume MUST NOT depend on the camera, the view, the phase or the gift-bringer.
- **FR-004**: Tracks MUST play in shuffled order: each once per round, never the same twice in a row.
- **FR-005**: Consecutive tracks MUST overlap in a crossfade of about 5 s.
- **FR-006**: Tracks MUST be matched to the same loudness within 1 dB.
- **FR-007**: No music file may be requested before music may play; only the current track and, near its
  end, the next one are loaded.
- **FR-008**: A music button MUST turn music off and on, be on by default, and be remembered on the device
  separately from the sound button.
- **FR-009**: If no music choice is saved, a saved "sound off" MUST count as "music off".
- **FR-010**: Hiding the page or turning music off MUST silence it within 1 s; showing it again or turning
  it on MUST continue the same track from the same place.
- **FR-011**: A failed track MUST be skipped; failures MUST never show an error or disturb the app.
- **FR-012**: The bells of both gift-bringers MUST sound in phrases of at most 7 s, 15 to 40 s apart, in
  flight only.
- **FR-013**: An arrival or departure seen live MUST ring once, unless bells rang in the last 15 s.
- **FR-014**: At their loudest the bells MUST stay at least 6 dB below the music's average level; they
  keep following the camera distance and do not change with the music switch.
- **FR-015**: The sound button MUST keep switching bells and effects, and its name MUST say so.
- **FR-016**: About MUST list every track with title, composer, source, licence and changes.
- **FR-017**: The how-to-use guide MUST explain the music button where audio is available.
- **FR-018**: Both hosting targets (Raspberry Pi and Cloudflare) MUST serve the music, without extra
  metered requests on Cloudflare.

### Key Entities

- **Music track**: title, composer, source, licence, changes made, audio file.
- **Music preference**: on or off, saved on the device beside the other preferences.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a typical home connection (25 Mbit/s) music is heard within 3 s of the first interaction.
- **SC-002**: A visitor hears about 23 minutes of music before any track repeats.
- **SC-003**: No silence longer than 1 s between tracks on that connection.
- **SC-004**: In 10 minutes of flight the bells sound for less than a third of the time.
- **SC-005**: Page load is not slower: nothing of the music is transferred before the first interaction.
- **SC-006**: All music together stays under 32 MB.

## Assumptions

- The user judged the recordings by ear; the build measures loudness but cannot judge taste.
- Trimming silence and matching loudness are allowed by the licences and are stated in the credits.
- No volume slider, track names or skip button (not asked for).
