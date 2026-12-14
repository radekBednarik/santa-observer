# Contract: Flyover UI and place data

## Journey summary panel (`InfoPanel`, also inside `StatusView`)

- Row label `Flying over`, value element `data-testid="info-flyover"`.
- Position: after `Next stop`, before `Arrives in`.
- Shown iff `phase === 'in-flight'`, `flight.altitudeM > 0` and place data is loaded.
- Value: `flyoverText(index, position)`; separator is ` · ` (space, U+00B7, space).

## Map layers (both projections)

Added after the place data loads, right after `city-label` in the layer order:

| Layer id | Source id | Type | minzoom | maxzoom |
|---|---|---|---|---|
| `geo-landmark` | `geo-landmarks` | symbol (icon + text) | 3.5 | 24 |
| `geo-river-label` | `geo-rivers` | symbol (line) | 3.5 | 9 |
| `geo-region-label` | `geo-labels` (filter kind in sea, lake, region) | symbol | 3.5 | 8 |
| `geo-continent-label` | `geo-labels` (filter kind continent) | symbol | 0 | 4.5 |
| `geo-ocean-label` | `geo-labels` (filter kind ocean) | symbol | 0 | 5.5 |

Images: `geo-landmark-natural`, `geo-landmark-built`.

## Landmark fact card

- `section.stop-details[data-testid="landmark-card"][role="dialog"]`,
  `aria-label="Landmark: <name>"`.
- Content: `h2` name, `data-testid="landmark-country"`, `data-testid="landmark-fact"`.
- Close: button `aria-label="Close"`, Escape (unless a modal `dialog[open]` is on top), map click
  elsewhere.
- Test hook (alongside the existing `__SANTA_MAP_*__` debug globals): `window.__SANTA_GEO__`
  with `layers` (the `geo-*` layer ids present), `rendered()` (names of the `geo-*` symbols
  currently rendered, from `queryRenderedFeatures`) and `landmarkPoint(id)` (screen point of a
  landmark, or null).

## Place data file

`packages/route-data/data/places.json` (see data-model.md), exported URL `placesUrl` and loader
`loadPlaces(fetch)` from `@santa/route-data`. Regenerate with
`pnpm --filter @santa/route-data places`.
