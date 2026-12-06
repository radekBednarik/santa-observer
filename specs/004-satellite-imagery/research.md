# Research: Satellite Imagery Basemap

## R1 - Imagery source

- **Decision**: EOX "Sentinel-2 cloudless" 2024 mosaic, Web Mercator XYZ tiles:
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg`
  (256 px JPEG, note `{y}` before `{x}`), native detail up to zoom 14 (about 10 m per pixel).
- **Rationale**: chosen by the user. Probed 2026-12-06: HTTP 200, `image/jpeg`,
  `Access-Control-Allow-Origin: *`, no key, cookie or account. Licence CC BY-NC-SA 4.0 (free for
  non-commercial use with attribution), which matches the constitution's "free for self-hosted,
  non-commercial use" rule.
- **Attribution text** (plain text: the entrypoint forbids quotes, so no HTML links):
  `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)`.
- **Alternatives considered**: Esri World Imagery (sharper, but proprietary terms; the operator
  can still configure it, see R4), NASA GIBS Blue Marble (public domain but ~500 m per pixel),
  self-hosting tiles (terabytes; far beyond the Pi, Constitution V).

## R2 - Rendering approach in MapLibre

- **Decision**: add a `raster` source (`satellite`) and a `raster` layer to the existing style,
  placed right above the `land` background and below `water`. The layer starts with
  `visibility: none`; switching basemap only toggles layout visibility (satellite layer on,
  `water` and `park` off) and swaps a few paint properties (brighter borders, stronger label
  halo). No `setStyle`, no map rebuild.
- **Rationale**: one map serves 2D and 3D (003 plan), so parity is automatic. `setStyle` would
  drop the journey layers and the 3D sleigh custom layer, breaking FR-004. A hidden raster layer
  requests no tiles, so night-map visitors download nothing extra. MapLibre overzooms raster
  tiles past the source `maxzoom` (FR-013) and draws the `land` background under missing tiles
  (FR-016).
- **Alternatives considered**: two complete styles swapped with `setStyle({diff})` (loses custom
  layers, re-adds sources), a second map instance (doubles GPU memory on phones).

## R3 - Attribution per basemap

- **Decision**: put the imagery attribution on the raster source.
- **Rationale**: MapLibre's attribution control lists only sources used by a visible layer
  (`tileManager.used`, checked in `attribution_control.ts`), so the imagery credit appears only
  in satellite mode, while the OpenFreeMap credit stays (borders and labels still use it): FR-010
  with no custom code.

## R4 - Configuration (swappable source)

- **Decision**: extend `config.json` with `imageryUrl` (XYZ template), `imageryAttribution` and
  `imageryMaxZoom` (integer 0-22), each falling back to the EOX default field by field. Nginx
  renders them from new environment variables `IMAGERY_URL`, `IMAGERY_ATTRIBUTION`,
  `IMAGERY_MAX_ZOOM`; `MAP_CONNECT_SRC`'s default gains `https://tiles.maps.eox.at`.
- **Rationale**: Constitution "Map data: swappable through configuration" and FR-011. Max zoom is
  configurable because sources differ (EOX 14, Esri 19) and a wrong value either blurs or
  requests missing tiles. The CSP origin stays an explicit operator setting, like the vector
  tiles today (FR-015: no other new origin).
- **Alternatives considered**: deriving the CSP origin from `IMAGERY_URL` in the entrypoint (one
  less setting, but a different pattern from the existing tile setting and more shell parsing).

## R5 - CSP

- **Decision**: only `connect-src` needs the imagery origin.
- **Rationale**: MapLibre 6 fetches raster tiles with `fetch` and decodes them with
  `createImageBitmap` (or a `blob:` image, already allowed by `img-src blob:`).

## R6 - Imagery failure notice

- **Decision**: classify MapLibre `error` events by `event.sourceId`: `satellite` → imagery
  notice (once per visit), anything else → the existing map notice (once). 404s are not error
  events in MapLibre (it falls back to parent tiles), so only real failures count.
- **Rationale**: MapLibre forwards tile-source errors with `sourceId` (`style.ts`,
  `setEventedParent(..., {sourceId})`). Since the satellite layer is hidden on the night map,
  imagery errors can only happen while satellite mode is on (clarification Q1).

## R7 - Preference storage

- **Decision**: add `basemap: 'night' | 'satellite'` to `ViewPreferences` in `@santa/core`
  (default `night`), parsed field by field like `view`; same storage key (`v1`) since unknown or
  missing fields already fall back.
- **Rationale**: FR-007, FR-008; keeps one preference record (data-model).

## R8 - Control placement

- **Decision**: a second pill group "Night map | Satellite" styled like the view toggle, stacked
  right above it on desktop and right below it on small screens; hidden in the status view
  (rendered only with the map, FR-014).
- **Rationale**: one click from both views (FR-002), reuses existing styling and `aria-pressed`
  semantics.

## R9 - Testing without network

- **Decision**: the e2e fixture also stubs the imagery origin with a tiny valid JPEG and serves
  the imagery fields in the stubbed `config.json`; a failure test aborts imagery requests.
- **Rationale**: Constitution III (no network in gating tests).
