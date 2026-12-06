# Contract: config.json and UI delta (004)

Delta over [001 HTTP contract](../../001-santa-observer-mvp/contracts/http-api.md) and
[002 delta](../../002-subpath-deployment/contracts/http-api.md).

## `GET <BASE_PATH>/config.json`

Three new fields; the existing three are unchanged.

```json
{
  "tilesUrl": "https://tiles.openfreemap.org/planet",
  "glyphsUrl": "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  "attribution": "OpenFreeMap © OpenMapTiles Data from OpenStreetMap",
  "imageryUrl": "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg",
  "imageryAttribution": "Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)",
  "imageryMaxZoom": 14
}
```

| Env var               | Default                                           | Meaning                                                              |
| --------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `IMAGERY_URL`         | EOX Sentinel-2 cloudless 2024 XYZ template        | Raster XYZ tile template (`{z}`, `{x}`, `{y}`), 256 px tiles          |
| `IMAGERY_ATTRIBUTION` | EOX / Copernicus credit                           | Shown in the attribution control while satellite mode is on          |
| `IMAGERY_MAX_ZOOM`    | `14`                                              | Finest zoom the source has; deeper zooms enlarge it. Integer 0-22    |
| `MAP_CONNECT_SRC`     | `https://tiles.openfreemap.org https://tiles.maps.eox.at` | CSP `connect-src` origins; must include the imagery origin |

- The container refuses to start when `IMAGERY_MAX_ZOOM` is not an integer 0-22, or any value
  contains `"`, `'`, `\`, `$` or control characters (same rule as the other map settings).
- The client falls back to the default field by field on a missing or invalid value
  (`imageryMaxZoom`: integer 0-22 as a number or numeric string).

## UI

- Basemap control: `role="group"`, `aria-label="Basemap"`, two buttons with `aria-pressed`:
  `data-testid="basemap-night"` ("Night map") and `data-testid="basemap-satellite"`
  ("Satellite"). Rendered only with the map (not in the status view).
- Map container exposes `data-basemap="night|satellite"` (the basemap actually applied to the
  map) for tests.
- Notice `{ id: 'imagery', message: "Satellite imagery couldn't be loaded. Santa's journey is
  still shown; switch to the night map for a clearer view." }`, at most once per visit.
