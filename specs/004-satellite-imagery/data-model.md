# Data Model: Satellite Imagery Basemap

## Basemap (enum)

`'night' | 'satellite'`. Default `'night'` (FR-007).

## View Preferences (extended, `@santa/core` `prefs`)

| Field        | Type                     | Default   | Rule                                  |
| ------------ | ------------------------ | --------- | ------------------------------------- |
| `view`       | `'2d' \| '3d'`           | `'2d'`    | unchanged                             |
| `follow`     | boolean                  | `true`    | unchanged                             |
| `areaStopId` | string (route stop id)   | absent    | unchanged                             |
| `basemap`    | `'night' \| 'satellite'` | `'night'` | any other or missing value → `night` |

Stored under the existing key `santa-observer:prefs:v1`; parsing stays field by field and never
throws. Serialization writes `basemap` always.

## App State (web store, extended)

- `basemap: Basemap`: restored from preferences in `ready()`, persisted on change.
- `setBasemap(basemap)`: sets and persists; does not touch view, follow, selection, panels, mode.

## App Config (extended, `config.json`)

| Field                | Type    | Default                                                                                                 | Validation                  |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------- | --------------------------- |
| `imageryUrl`         | string  | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg` | non-empty string            |
| `imageryAttribution` | string  | `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)`        | non-empty string            |
| `imageryMaxZoom`     | integer | `14`                                                                                                    | integer 0-22 (number or numeric string) |

Each invalid or missing field falls back to its default independently.

## Map Error Kind

`classifyMapError(event) → 'imagery' | 'map'`: `'imagery'` when `event.sourceId` is the satellite
source id, else `'map'`. Each kind notifies at most once per map.

## State transitions

```text
night --setBasemap('satellite')--> satellite   (satellite layer visible; water/park hidden)
satellite --setBasemap('night')--> night       (satellite layer hidden; night paint restored)
```

Transitions are idempotent; the last call wins.
