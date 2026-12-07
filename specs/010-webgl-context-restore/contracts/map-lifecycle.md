# Contract: Map Lifecycle Across a Graphics Loss

## `useMaplibre(container, config)` (apps/web/src/map/useMaplibre.ts)

Returns `{ map, styleReady, styleGeneration, failed, resourceFailed, imageryFailed }`.

- `styleReady` becomes `false` on the map's `webglcontextlost` event.
- Every `style.load` sets `styleReady = true` and increments `styleGeneration`.
- A new map (config change) starts at `styleReady = false`, `styleGeneration = 0`.

## MapView effects

Every effect that touches the style depends on `styleReady` and `styleGeneration`, so it is
cleaned up on loss and runs again on each rebuilt style.

## Page observables (existing, used by e2e)

`[data-testid="map"]`: `data-journey-ready`, `data-santa-model` (`idle|loading|ready|failed`),
`data-santa-model-shown`, `data-santa-icon` (`visible|hidden`), `data-model-animated`,
`data-view`, `data-basemap`, `data-next-stop`.
