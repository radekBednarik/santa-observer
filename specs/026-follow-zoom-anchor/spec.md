# Feature Specification: Zoom Stays on the Followed Gift-Bringer

**Feature Branch**: `026-follow-zoom-anchor`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Currently, when user sets the camera to follow Santa/Jezisek, the scrolling to zoom in is zooming to where the mouse cursor is on the screen. After zoom is finished, the camera realigns to the focused gift bringer, which leads to a jarring experience. If the user does NOT focus on the gift bringer (by enabling Follow ...), the zoom must be centered to where the mouse is. BUT, if Follow ... is set on, the zoom in/out must be always relative to the focused/followed gift bringer."

## Clarifications

### Session 2026-12-22

- Q: On the 2D map any zoom turns Follow off today, while the globe keeps following. What should
  zooming in 2D do while Follow is on? → A: Keep following, the same as the globe. Dragging or
  arrow-key panning still turns Follow off in 2D.

This replaces the zoom part of specs/001 FR-012 and specs/005 FR-014 (any 2D zoom stopped
following). Their pan part stays.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Zoom on the followed gift-bringer (Priority: P1)

A visitor follows Santa or Ježíšek and scrolls to look closer or further away. Wherever the mouse
is, the view grows or shrinks around the gift-bringer, who stays put on the screen. Nothing slides
away and nothing snaps back when the zoom ends.

**Why this priority**: This is the reported fault.

**Independent Test**: Follow the gift-bringer, put the pointer near a corner, scroll, and compare
the gift-bringer's place on the screen before, during and after the zoom.

**Acceptance Scenarios**:

1. **Given** the globe with Follow on and the pointer away from the centre, **When** the visitor
   scrolls in or out, **Then** the gift-bringer keeps their place on the screen in every frame.
2. **Given** the 2D map with Follow on and the pointer away from the centre, **When** the visitor
   scrolls in or out, **Then** the same holds and Follow stays on.
3. **Given** Follow on in either view, **When** the visitor zooms by pinch, double-click,
   double-tap or the + / − keys, **Then** the same holds.
4. **Given** Follow on and a gift-bringer in flight, **When** the visitor zooms for several
   seconds, **Then** the camera keeps up with the flight during the zoom.

---

### User Story 2 - Zoom at the pointer when not following (Priority: P1)

A visitor explores the map with Follow off. Scrolling zooms towards the place under the mouse.

**Why this priority**: The other half of the request; it must survive the fix, also after Follow
has been switched on and off.

**Independent Test**: Turn Follow off, point at a place away from the centre, scroll, and check the
place is still under the pointer.

**Acceptance Scenarios**:

1. **Given** Follow off in either view, **When** the visitor scrolls, **Then** the place under the
   pointer stays under the pointer.
2. **Given** Follow was on and is turned off, **When** the visitor scrolls, **Then** the zoom is
   at the pointer again; and turning Follow back on makes it relative to the gift-bringer again.

---

### User Story 3 - Panning the 2D map still lets go (Priority: P2)

A visitor following in 2D drags the map or presses an arrow key to look elsewhere. Follow turns
off, as today.

**Why this priority**: Guards today's way out of following in 2D.

**Independent Test**: Follow in 2D, drag, and see Follow switch off; repeat with an arrow key.

**Acceptance Scenarios**:

1. **Given** the 2D map with Follow on, **When** the visitor drags with the mouse or one finger,
   or presses an arrow key, **Then** Follow turns off and the map moves.

### Edge Cases

- A two-finger pinch in 2D also moves the fingers' midpoint: that is a zoom, so Follow stays on.
  Lifting one finger afterwards does not let go either; a new one-finger drag does.
- Gift-bringer at home (before departure, after return): the zoom keeps the home view that
  following shows, including the 2D view held against the map's top edge.
- During a close-up (specs/016, 024, 025) the zoom is relative to the framed scene, and the
  visitor's zoom still ends the automatic zoom.
- Zooming at the closest or furthest allowed zoom changes nothing and moves nothing.
- Shift-drag box zoom while following uses the box's zoom but stays on the gift-bringer.
- Drawing quality drops during a pinch on a slow device: the pinch goes on, with Follow on or off.
- Follow toggled between zooms takes effect from the next zoom gesture.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: While Follow is on, in 2D and in 3D, every zoom input (wheel, trackpad, pinch,
  double-click, double-tap, tap-and-drag, keyboard, box) MUST keep the followed view centre fixed
  on the screen, regardless of where the pointer or fingers are.
- **FR-002**: While Follow is on, the camera MUST keep up with the gift-bringer's movement during
  a zoom, so that no visible correction happens when it ends.
- **FR-003**: While Follow is off, wheel, pinch, double-click and double-tap zoom MUST be anchored
  at the pointer or fingers, in 2D and in 3D.
- **FR-004**: Changing Follow or the view MUST switch between FR-001 and FR-003 every time.
- **FR-005**: Zooming in 2D MUST NOT turn Follow off.
- **FR-006**: A one-finger or mouse drag, or an arrow key, in 2D MUST still turn Follow off.
- **FR-007**: The visitor's zoom MUST be kept after the gesture, and MUST still end an automatic
  close-up zoom (specs/016 FR-022).
- **FR-008**: On the globe, turning, tilting, orbiting and "Behind Santa" MUST work as before.
- **FR-009**: The how-to-use guide MUST say that zooming keeps the gift-bringer in the centre.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In both views with Follow on, scrolling with the pointer far from the centre moves
  the followed centre by at most 2 pixels in every observed frame, during and after the zoom.
- **SC-002**: In both views with Follow off, the place under the pointer moves by at most 5 pixels
  over a zoom of at least half a level.
- **SC-003**: Follow is still on after 100% of zoom inputs in both views, and off after 100% of
  2D drags and arrow keys.

## Assumptions

- "Relative to the gift-bringer" means the point following already centres on: the gift-bringer in
  flight, their home while at home, the framed scene during a close-up.
- Keyboard zoom without Follow stays at the screen centre, since there is no pointer to use.
- Zoom speed, limits and easing do not change. Nothing new is saved or configured.
