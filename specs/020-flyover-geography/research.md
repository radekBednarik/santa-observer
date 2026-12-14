# Research: Flyover Geography

## R1 - Source of outlines and names

- **Decision**: Natural Earth (public domain), downloaded by a dev-only generation script and
  reduced into one committed data file, the same way `packages/route-data/scripts/enrich.ts`
  already downloads `ne_10m_land`:
  - countries: `ne_110m_admin_0_countries` (177 countries, `NAME_EN`, `CONTINENT`);
  - continents: the 7 `Continent` features of `ne_110m_geography_regions_polys`;
  - oceans and seas: `ne_50m_geography_marine_polys`, kinds ocean, sea, gulf, bay, strait,
    channel with `scalerank <= 2` (7 oceans and about 50 seas);
  - natural regions: `ne_50m_geography_regions_polys` with `scalerank <= 2` (ranges, deserts,
    plateaus, plains, basins, peninsulas, island groups, tundra, geoareas), minus continents
    and minus features whose name equals a country's name (Iceland, Madagascar, Japan,
    Philippines, New Zealand would read "Iceland · Iceland");
  - lakes: `ne_110m_lakes` (24 big lakes);
  - rivers: `ne_110m_rivers_lake_centerlines` (13 big rivers, map only).
- **Rationale**: free, no key, already credited in About ("Land and sea from Natural Earth");
  coarse world-scale outlines match the spec's assumption (a few km off at coasts is fine).
  110m countries keep the download small; 50m marine/regions give enough seas and ranges.
- **Alternatives considered**: the OpenFreeMap vector tiles' `water_name` / `mountain_peak`
  layers (no polygons for lookup, nothing at far-out zooms, tiles not loaded for the text-only
  view); world-atlas TopoJSON (countries only); 10m data (megabytes).

## R2 - Name normalisation

- **Decision**: Use `NAME_EN` / `name_en`, then turn all-caps names into title case with small
  words kept lower ("Plateau of Tibet", "Bay of Bengal"); "Caucasus Mts." becomes "Caucasus
  Mountains", "Península Ibérica" becomes "Iberian Peninsula". "North/South Pacific Ocean" and
  "North/South Atlantic Ocean" are merged by name to "Pacific Ocean" and "Atlantic Ocean" (both
  halves keep their own outline and label point). A small override table in the script holds
  these fixes.
- **Rationale**: Spec examples ("Pacific Ocean", "Sahara") and FR-018 (English).

## R3 - Point lookup

- **Decision**: A pure core module `packages/santa-core/src/flyover/` with
  `createFlyoverIndex(places)` and `flyoverText(index, point)`, using
  `@turf/boolean-point-in-polygon` (already a dev dependency of route-data; MIT, maintained,
  release 2025) behind a bounding-box prefilter. Planar lon/lat tests, as Natural Earth draws
  its polygons (Antarctica's ring closes along the ±180 meridian and -90 latitude, so the planar
  test is correct there; the date line is handled because no Natural Earth polygon crosses it).
- **Order**: lake (→ "<lake> · <country>") → country (+ smallest containing region, else
  continent from `CONTINENT`) → marine (smallest area containing the point; a sea beats its
  ocean) → continent polygon (land in no country, e.g. a gap) → the sea or ocean with the
  nearest outline as the fallback (FR-005). Countries come before seas because the 50m sea
  outlines overlap the 110m coasts (independent review: New York, Lisbon and Hong Kong read
  as sea); the nearest-outline fallback replaced a nearest-label one that called Istanbul
  "Arctic Ocean". "Seven seas (open ocean)" countries (small islands) read "<country> · <nearest
  ocean>".
- **Rationale**: Constitution I and II (pure, shared by both views and the text-only view); the
  lookup runs at most once per shown second with ~350 bbox checks, far below a millisecond.
- **Alternatives**: d3-geo `geoContains` (spherical, but needs reversed winding for Natural
  Earth data and adds a dependency); a hand-written ray cast (Constitution IV prefers reuse).

## R4 - Delivery to the browser

- **Decision**: The generated `packages/route-data/data/places.json` is exposed like the route:
  `placesUrl = new URL('../data/places.json', import.meta.url)` (Vite emits a content-hashed
  asset under `data/`, served by the Pi and by Cloudflare with the existing immutable caching),
  plus `loadPlaces(fetch)` that validates with a valibot schema `parsePlaces` in core. The web
  app starts loading it after the first render (`useEffect` in `App`), so the map is not delayed
  (SC-006). A failed load leaves `places = 'failed'`: no row, no layers (FR-017).
- **Size**: coordinates rounded to 2 decimals (about 1 km), consecutive duplicates dropped,
  rings simplified with Douglas-Peucker at 0.05° (`@turf/simplify`, dev-only in route-data).
  Budget: under 600 KB gzip (SC-005); the script prints raw and gzip sizes and a test fails
  above the budget.
- **Alternatives**: a JS chunk via `import()` of JSON (parsing JSON-in-JS is slower and
  bypasses the route's validated-data pattern); bundling into the main chunk (delays SC-006).

## R5 - Label points

- **Decision**: The script computes one label point per area with `polylabel` (pole of
  inaccessibility of the largest polygon; ISC, mapbox, maintained). Natural Earth's own
  `LABEL_X/Y` is not available for regions and marine polygons. Continent and ocean label points
  may be overridden in the script's table where polylabel lands badly (e.g. Asia, Europe).
- **Rationale**: FR-011 clarification: one fixed point per region, like country names.

## R6 - Height tiers

- **Decision**: MapLibre symbol layers with zoom ranges (both projections use the same raw zoom;
  on the globe raw zoom already includes the planet scale, memory note 014):

  | Layer | Kinds | Zoom range | Text size |
  |---|---|---|---|
  | `geo-ocean-label` | ocean | 0 - 5.5 | 18 → 14 |
  | `geo-continent-label` | continent | 0 - 4.5 | 20 → 15 |
  | `geo-region-label` | sea, gulf, bay, strait, channel, lake, natural region | 3.5 - 8 | 12 → 15 |
  | `geo-river-label` | river (line placement) | 3.5 - 9 | 11 |
  | `geo-landmark` | landmark icon + name | 3.5 - 24 | 11 → 13 |

  A 1000 px wide view spans about 4,900 km at zoom 4 and 3,500 km at 4.5 near the equator, and
  800 km at about 6.6. Revised after the visual check: the globe follow camera's farthest zoom
  (4, tilted 50°) is the user's curvature view, and with the middle tier from 4.5 it showed no
  new names at all, so the middle tier starts at 3.5 and overlaps the far one up to 4.5, where
  the continent names have faded out.
  Text opacity fades over the last 0.5 zoom of each range. On a narrower phone screen the
  span at a given zoom is smaller; the spec's spans are approximate, so one zoom scale serves all
  screens.
- **Collision**: each layer `text-allow-overlap: false`; MapLibre places symbols from the top
  layer down, so the order is landmark < river < region < continent < ocean (ocean on top).
  The layers go right after `city-label`, below every journey layer, so the journey's own
  symbols draw above them and win taps (FR-009).
- **Far side**: MapLibre's globe hides symbols on the far hemisphere (FR-008), no extra work.

## R7 - Look

- **Decision**: oceans and seas: light blue `#9fc3ff`. The OpenFreeMap glyph server serves
  "Noto Sans Italic" and "Noto Sans Bold" (checked, HTTP 200); italic is used for oceans, seas,
  rivers and regions, with
  `text-letter-spacing` 0.2 (oceans, continents 0.3), continents in `Noto Sans Bold` upper-case
  with low opacity; regions `#d9c9a3` (sandy). Landmarks: a gold star-in-circle icon for built
  sights and a mountain icon for natural ones, drawn on a canvas like `giftIcons.ts`, name in
  Noto Sans Regular `#ffe9a8` under the icon. Satellite basemap: darker, wider halos (same
  approach as `SATELLITE_OVERLAY_PAINT`), applied through `basemapPlan`, which skips layers not
  yet added (the place layers arrive later).

## R8 - Landmark taps and the fact card

- **Decision**: `map.on('click', 'geo-landmark', ...)` opens the card unless a journey feature
  (stop, gift, refreshment stand, Santa) is under the pointer: the handler queries those layers
  at the same point and yields. The store gets `selectedLandmark: string | null` (landmark id).
  Selecting a landmark closes the stop details and vice versa (one card at a time). `LandmarkCard`
  reuses the `.stop-details` styling and its Escape handling, with `role="dialog"` and
  `aria-label`, focus moves to its close button on open. A tap on the map elsewhere closes it
  (the existing map click handler that clears the stop selection clears this too). Follow is
  untouched: no camera call is made.
- **Cursor**: pointer over landmarks, like stops.

## R9 - Readout visibility

- **Decision**: the row shows when `snapshot.phase === 'in-flight'` and
  `snapshot.flight.altitudeM > 0` (specs/017: 0 m exactly while standing at a pit stop or on the
  ground) and the places index is ready. The text is memoised on the position rounded to 0.01°
  so the lookup runs at most once per position change.

## R10 - Landmarks set

- **Decision**: a hand-written `packages/route-data/data/landmarks.json` with 60 entries
  (id, name, country, lon, lat, kind natural|built, fact ≤ 140 characters), at least 5 per
  inhabited continent, copied into `places.json` by the script. Facts are written for this
  project (no licence issue). Validated by the core schema (fact length, coordinates).
