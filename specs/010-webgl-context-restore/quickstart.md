# Quickstart: Validate Context Restore

## Automated

```sh
pnpm --filter @santa/web test -- useMaplibre   # unit: styleReady / styleGeneration
pnpm e2e -- context-restore                    # e2e: real loss and restore in Chromium
```

## Scenarios (see [contracts/map-lifecycle.md](./contracts/map-lifecycle.md))

1. **3D team back (US1)**: globe, 3D team ready. Lose the context: no map-update errors. Restore:
   `data-santa-model="ready"`, `data-santa-model-shown="true"`, `data-santa-icon="hidden"`,
   `data-model-animated="true"` and the pose keeps changing.
2. **Wiring back (US2)**: 2D, satellite basemap. Lose: `data-journey-ready` is removed. Restore:
   `data-journey-ready="true"`, `data-view="2d"`, `data-basemap="satellite"`, the flat picture is
   visible and Santa's drawn position keeps moving; switching to 3D shows the 3D team.

## Manual (Chrome DevTools console on the globe)

```js
const gl = document.querySelector('.maplibregl-canvas').getContext('webgl2');
const ext = gl.getExtension('WEBGL_lose_context');
ext.loseContext();
setTimeout(() => ext.restoreContext(), 2000);
```

The globe comes back with the galloping 3D team.
