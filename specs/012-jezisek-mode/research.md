# Research: Ježíšek Mode

## R1 – How Ježíšek's schedule and home reach every time function

- **Decision**: a derived route. `bringerRoute(route, 'jezisek')` returns
  `{ ...route, home: BETHLEHEM, scheduleShiftMinutes: 360, landSpans: [[], ...route.landSpans.slice(1, -1), []] }`,
  deep-frozen and memoised per base route (WeakMap), so its identity is stable and the existing
  per-route caches (`legGeometries`, timelines) work unchanged. `times.ts` uses
  `Date.UTC(year, 11, 25) - (route.scheduleShiftMinutes ?? 0) * 60_000` as its base instant.
  `bringerRoute(route, 'santa')` returns `route` itself.
- **Rationale**: every consumer (state, path, area status, preview bounds, stop details) already
  takes a `Route`, so swapping one object makes all of them follow Ježíšek. Leg geometry
  (departure arcs, pivots) uses flight durations derived from relative offsets, which a uniform
  shift does not change. The season year is still taken from the unshifted instant. The
  departure moves from 24 Dec 10:00 UTC to 04:00 UTC, so it stays inside the same year.
- **Home legs**: route data holds land spans only for Santa's North Pole legs. Reusing them on the
  Bethlehem legs would drop gifts over the sea, so those two legs get no spans and the in-flight
  share is spread over the other legs. The final total is still exact (`flightGiftsAfter`
  normalises by total land seconds). The spec records this.
- **Alternatives**: (a) a `bringer` parameter on every core function: a wide API change and easy
  to miss a call site. (b) Shifting `arrivalOffsetSeconds`: breaks the schema ranges and changes
  nothing that (a) or the derived route does not. (c) Computing Bethlehem land spans in
  `route-data/enrich.ts`: needs the coastline download and a schema bump, for a small visual gain.

## R2 – Switching without a reload

- **Decision**: the store keeps `baseRoute` and `bringer`, and `route` is the active derived
  route. `setBringer` swaps `route`, persists the choice and, during a preview, replaces the
  preview clock with one for the new bringer's night. It keeps the same elapsed time since
  departure, the speed and the paused state (`createPreviewClock` gains `atUtc`, `speed` and
  `paused` options). The ticker gains `setRoute(route)`, and `Main` keys its runtime on the base
  route, so time sync is not restarted. `MapView` already re-attaches its journey layers when
  `route` changes. The layers are idempotent, and a fresh updater writes every stop's visited
  flag on its first frame, so stale flags cannot remain. Pops only fire for arrivals under one
  second old, so a switch never bursts.
- **Alternatives**: remounting `MapView` with `key={bringer}` loses the camera (FR-003) and
  reloads tiles.

## R3 – The figure in 3D

- **Decision**: `jezisekModel.ts` builds a `Group` from three.js primitives in the toy-like style
  of `sleighModel.ts`:
  - child: robe as a lathe or cone in white with a gold hem, sphere head in skin tone, golden
    hair cap, gold halo torus behind the head, arms forward;
  - cloud: 5 to 7 merged white spheres under the child;
  - two angels: smaller robes, heads, halos and two flattened-ellipsoid wings each, placed behind
    and to each side;
  - glow: one additive-blended camera-facing quad with a radial-gradient texture made in code,
    at most 2× the group's extent, `depthWrite: false`.

  It returns `{ root, parts, wings }` with named parts (`child`, `robe`, `halo`, `cloud`,
  `angel-left`, `angel-right`, `glow`) for `__SANTA_MODEL_PARTS__`. It is sized and anchored
  through the existing team placement: the group is scaled to the team's length, so
  `size.ts`/`placement.ts` rules apply unchanged.
- **Animation**: the pure `jezisekAnimation.ts` returns `{ bob, wingAngle }` for a time and a
  still flag. The float bob is ±3 % of size at 0.5 Hz and the wings beat ±25° at 1.6 Hz. Still
  means zero, which covers reduced motion and low quality.
- **Swap**: `createSleighLayer` gets `getBringer()`. It builds the Ježíšek group lazily the first
  time it is needed, toggles `visible` on the two roots and uses the Ježíšek release point for
  falling gifts. Both roots are rebuilt on context restore through the existing path.
- **Alternatives**: a downloaded model (FR-024 forbids it; licence and tone risk).

## R4 – Gifts in the soft palette

- **Decision**: `gifts.ts` exports `SOFT_WRAPPING = [0xfaf7f0 (white), 0xf3e5c0 (cream),
  0xe0b84a (gold), 0xfff4d6 (ivory)]` with gold or white ribbons, and `wrappingFor(bringer)`.
  `giftIcons.ts` emits a second icon set `gift-soft-N`. The visited-gift symbol layer's
  `icon-image` expression is rebuilt with the prefix for the bringer. The 3D visited and falling
  gift materials are recoloured when the bringer changes (instanced colour attribute).
  `giftColourIndex(stopIndex)` stays and indexes the active palette (modulo its length).

## R5 – Golden stardust trail

- **Decision**: `stardust.ts` mirrors `lights.ts`: a 96×40 RGBA pattern at pixel ratio 2. A
  horizontal ribbon with a soft vertical falloff runs from warm white (#fff6d8) at the centre to
  gold (#ffd166) at the edges. Six small 4-point sparkles sit at fixed x positions, and their
  brightness follows a twinkle table offset by the step, so the pattern drifts forward. A still
  frame shows all sparkles at medium brightness. `applyBringerStyle` switches `line-pattern`
  between `LIGHTS_IMAGE` and `STARDUST_IMAGE` and the glow colour (gold ↔ warm white), and the
  animator writes into the active image. Same 250 ms step, so it changes 4 times a second
  (SC-005).

## R6 – Little bell sound

- **Decision**: `scripts/make-little-bell.ts` (Node) synthesises a 1.6 s mono, 22.05 kHz, 16-bit
  WAV (about 70 KB). It uses additive inharmonic partials of a small hand bell (fundamental
  1568 Hz; ratios 1, 2.32, 4.25, 6.63 with decays 1.2, 0.6, 0.35, 0.2 s) and a 3 ms attack. The
  result is committed as `little-bell.wav`, with a credit "Little bell – synthesised for Santa
  Observer", licence CC0 1.0. `credits.test.ts` already checks that every audio file is credited
  and within the budget.
- **Schedule**: the pure `littleBell.ts` takes `{ now, mode, arrived, rng }` and keeps
  `{ nextFlyingRing, lastArrivalRing }`. In flight it plays one soft strike (level 0.5) every
  4 to 7 s, with the next delay from the seeded RNG. On arrival it plays 3 strikes 0.4 s apart at
  level 1, unless the last arrival ring began less than 8 s ago. Parked and silent produce
  nothing. A pause or a jump never fires a burst: the next ring is never before `now`.
- **Player**: `bellPlayer` loads both clips on unlock and gets `setVoice('sleigh' | 'little-bell')`
  and `arrive()`. In the little-bell voice the scheduler starts single copies at the strike times
  instead of the loop. The arrival is detected in the hook when `stopsVisited` grows while the
  phase is `at-stop`, live or preview. The pause and gain rules are shared.
- **Alternatives**: a downloaded CC0 recording (search plus licence verification, adds bytes);
  live oscillator synthesis (a second audio path to test).

## R7 – Theme

- **Decision**: a `useEffect` in `App` sets `document.documentElement.dataset.bringer`. CSS
  overrides the existing custom properties under `:root[data-bringer='jezisek']`:
  - `--sky #0a1430`, `--panel-solid #12204a`, panel and control backgrounds in navy;
  - `--text #fffdf6`, `--muted #d8dcef`, `--accent #ffd166`;
  - `--red` (pressed state) → deep gold-brown `#8a5a00`, `--green` → `#2a3f7a`;
  - `--candy-stripe` → a gold/white stripe, `--holly` → an 8-point gold star SVG.

  `palette.ts` gains `SACRAL_PALETTE` with the same keys, and the contrast test runs over both.
  Any hard-coded colours in `app.css` that read as Santa-specific move behind tokens.

## R8 – Texts

- **Decision**: `src/bringer/bringer.ts` exports `BRINGER_TEXT: Record<Bringer, { name, possessive,
  home, soundName }>`:
  - santa → `'Santa'`, `"Santa's"`, `'the North Pole'`, `'Sleigh bells'`;
  - jezisek → `'Ježíšek'`, `"Ježíšek's"`, `'Bethlehem'`, `'Bell'`.

  Components read them through `useBringer()`. The About panel adds one explanatory sentence for
  Ježíšek. The app title "Santa Observer" and the tab icon stay.

## R9 – The switch

- **Decision**: `BringerToggle` is a `role="radiogroup"` with `aria-label="Gift-bringer"` and two
  `role="radio"` buttons with `aria-checked`. Arrow keys move the selection, and the chosen
  option has a gold fill and a check mark, so the state is not shown by colour only. It is placed
  in the top control row beside the view and basemap toggles, and in the status view. It is also
  exposed as `data-bringer` on the map container and as `window.__SANTA_BRINGER__` for e2e.
