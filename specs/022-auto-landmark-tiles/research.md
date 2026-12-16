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
- **Height**: from zoom 3.75, where landmark icons are clearly drawn (they fade in from 3.5 to 4). Not 4:
  the follow view's furthest zoom is 4 and the globe's camera settles at 3.9995.
- **Obstacles**: the on-screen boxes of the info panel, preview banner, My location, notices, compass,
  the switches and buttons, plus the automatic tile's place, which counts also while no tile is open:
  otherwise a landmark under the tile would open, hide and reopen it forever.
- **Alternatives**: `queryRenderedFeatures` (drops landmarks whose label collides, changes while labels
  fade, and flickers as the globe turns); rejected.

## R3 - Highlight

- **Decision**: one symbol layer `geo-landmark-highlight` (own one-point source) with the same picture
  at 1.6 times the size and the name, allowed to overlap, above the other place names and below the
  journey layers; the normal landmark layer filters the highlighted one out. Around it a pulsing ring
  as a MapLibre `Marker` with a CSS animation, pointer events off.
- **Rationale**: the picture stays under the sleigh like every landmark and stays clickable through the
  usual lookup. A CSS ring needs no map repaint: on the 2D map a pulsing layer would redraw the map
  every frame (specs/019 removed exactly that for Santa's marker). Marker hides itself behind the
  globe (`opacityWhenCovered`).
- **Still ring**: CSS `prefers-reduced-motion` and the map container's `data-quality="low"`.
- **Alternatives**: a circle layer animated by paint properties (redraws); the whole highlight as a
  marker (would cover the sleigh and lose the click lookup).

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
