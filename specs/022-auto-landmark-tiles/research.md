# Research: Automatic Landmark Tiles

## R1 - Deciding which tile to show

- **Decision**: a pure state machine, `createLandmarkTour()` with `step(input)`, in
  `apps/web/src/landmarks/landmarkTour.ts`. Input: the time, whether the tour may run, the hold
  state, the landmarks in view with their fit (R2) and distance, and what is open in the store.
  Output: open this landmark, close the automatic tile, or leave everything as it is.
- **Rationale**: the rules (round order, skips, pauses, holds) are the risky part; a pure machine with
  an injected time is testable without a map (constitution I, III).
- **Dismissals** come from a store subscription: a change that closes something without opening
  anything else, not made by the tour, is the visitor's. So ×, Esc and a click on the empty map need
  no wiring, and nothing is missed between two steps.
- **Alternatives**: timers in the card component (cannot know the view, hard to test); driving it from
  the per-frame ticker (60 times a second for a decision that is needed twice a second).

## R2 - When a landmark is visible

- **Decision**: every 500 ms project the 61 points and classify each: `good` (24 px or more inside the
  map and outside every obstacle), `edge` (inside the map and outside every obstacle, but closer than
  24 px), `covered` (inside the map, under an obstacle), or not in view. A tile opens only for `good`,
  stays for `good` and `edge`, and a landmark's history (shown, closed) is forgotten only when it is
  not in view at all. The two margins are the hysteresis that stops flicker at the edge.
- **Horizon**: `map.project` also returns a point for the far side of the globe. `map.unproject` of that
  point gives the near-side place, so a round trip that lands more than 50 km away means the landmark
  is behind the horizon. Public API only; MapLibre has no public occlusion query.
- **Height**: from zoom 3.5, where the landmark layer starts (its own constant). A higher limit was
  wrong twice: following on the globe settles at 3.9995, or as low as 3.68, depending on the latitude.
- **Obstacles**: the on-screen boxes of the info panel, preview banner, My location, notices, compass,
  the switches and buttons, plus the automatic tile's place, which counts also while no tile is open:
  otherwise a landmark under the tile would open, hide and reopen it forever.
- **Alternatives**: `queryRenderedFeatures` (drops landmarks whose label collides, changes while labels
  fade, and flickers as the globe turns); rejected.

## R3 - Highlight

- **Decision**: three layers on one one-point source, above the night shading and below the
  journey: the same picture at 1.6 times the size with the name, allowed to overlap
  (`geo-landmark-highlight`), a gold ring (`geo-landmark-ring`) and a second ring that grows and fades
  (`geo-landmark-pulse`), animated by the map's own paint
  transitions. The normal landmark layer filters
  the highlighted one out.
- **Rationale**: it stays under the sleigh like every landmark and stays clickable through the usual
  lookup. On the globe the map redraws every frame anyway, so drawing it there costs next to nothing.
- **2D**: the pulse keeps the flat map redrawing while a tile is open. It already redraws while following
  (the camera moves) and for the trail's twinkling lights in high quality, and a tile is open there only
  when the visitor opened one. Not measured separately.
- **Still ring**: the map's rendering quality, which is low under reduced motion too.
- **Measured alternatives** (results.md): a MapLibre `Marker` animated by CSS has to be moved every
  frame and cost 11.6 % processor time; stepping the pulse from a timer 7.3 %; transitions 2.8 %.

## R4 - What is open, and who opened it

- **Decision**: the store gets `landmarkOrigin: 'visitor' | 'auto' | 'kept'`, next to
  `selectedLandmark`. `auto` is opened by the tour, `kept` is an automatic tile the visitor took over
  by choosing its landmark (stays in its place), `visitor` is everything else. The tour opens and
  closes through its own action, `showAutoLandmark(id | null)`, which refuses when anything of the
  visitor's is open, so FR-010 is enforced in one place.

## R5 - Tile behaviour and place

- **Decision**: for `auto` the card is a `region` (not a `dialog`), does not move focus and does not
  announce itself. `auto` and `kept` get the class `auto`, which outside the phone layout puts the card
  below the compass, narrows it on small windows so it never meets the info panel or the preview
  banner (both at most 22rem wide there), limits its height to end above the switches, and lowers the
  photo, then drops it, in short windows.
- **Reading**: `:hover` and focus inside the card hold the rotation (WCAG 2.2.2).

## R6 - Phone layout

- **Decision**: `(max-width: 600px), (max-height: 500px)`, the query every phone rule in `app.css`
  uses, as one exported constant and a `useSyncExternalStore` hook like `usePointerKind`.

## R7 - Preference

- **Decision**: `autoLandmarks: boolean` in the saved view preferences, `true` both for first visits
  and when missing from earlier saved preferences, as for snow (specs/011). The e2e suite's seeded
  preferences turn it off, so tiles do not open over other specs.

## R8 - Guide

- **Decision**: one line on the Following page (Settings already has its maximum of 7) when the globe is available and the layout is not a
  phone's. The guide version is not raised: earlier features did not re-open the guide either.
