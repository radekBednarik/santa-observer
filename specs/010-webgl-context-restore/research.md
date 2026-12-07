# Research: Santa Comes Back After the Browser Resets the Map's Graphics

## R1. What happens today (reproduced)

- **Decision**: Fix the app's reaction, not MapLibre's restore. A probe in headless Chromium
  (`WEBGL_lose_context.loseContext()` then `restoreContext()` on the 3D globe) showed:
  - MapLibre warns "Custom layer with id 'santa-model' cannot be restored after WebGL context
    loss" and drops the layer; the team's pose stops changing.
  - `data-santa-model` stays `ready` and `data-santa-icon` stays `hidden`: no Santa on the globe.
  - Frames throw `Cannot read properties of null (reading 'getProjection')` while the style is
    gone ("Frame update failed").
  - After the restore, MapLibre's rebuilt style works: Santa's flat source and the path update.
- **Rationale**: MapLibre 6.20 snapshots the style (`style.serialize()` plus images) on loss and
  calls `setStyle(snapshot, { diff: false })` on restore, then `style.load` fires. Only custom
  layers, listeners on them and feature state are lost; those are the app's to rebuild.
- **Alternatives considered**: Recreating the whole map on restore: heavier, resets the camera and
  re-downloads tiles; rejected.

## R2. How the app learns the style is usable again

- **Decision**: Listen to `webglcontextlost` (map event) to mark the style unusable, and to every
  `style.load` (not just the first) to mark it usable; count style loads in `styleGeneration`.
- **Rationale**: `style.load` fires after the snapshot style is parsed, which is all
  `addLayer`/`setFeatureState`/`setProjection` need (same reasoning as the first load). The same
  sequence (lost, rebuild, `style.load`) also happens when MapLibre's workers restart. A counter
  makes effects re-run even if React batches a false/true pair into one render.
- **Alternatives considered**: `webglcontextrestored` alone: it fires right after `setStyle`
  starts, possibly before the new style is loaded, so `addLayer` could fail.

## R3. Rebuilding the 3D team

- **Decision**: On loss, `MapView` replaces the model state with a fresh
  `{ presentation: 'idle' | 'failed', layer: null }` object; the journey effect's normal
  `model.sync()` and `model.start()` after the rebuild create a new layer. Remove the layer's own
  `webglcontextlost` -> `fail()` handler. On a worker restart MapLibre also fires
  `webglcontextlost` but replaces the style without calling custom layers' `onRemove`, so the
  loss handler removes the old layer itself while that style still exists (review finding).
- **Rationale**: A fresh object makes an in-flight `import()`/load ignore its result (existing
  `model.current !== current` checks). Removing the layer's handler means a loss is never a
  permanent failure (FR-002); on a real loss MapLibre calls `onRemove`, which disposes three.js
  resources.
  The model files are cached by the browser, so rebuilding is cheap.
- **Alternatives considered**: Keep `fail()` and reset `failed` on restore: would also undo real
  load failures and needs a second state; rejected.

## R4. Deterministic e2e

- **Decision**: Force loss and restore with `WEBGL_lose_context` on MapLibre's canvas and assert
  observable page state with polling expectations (`data-santa-model`, `data-santa-model-shown`,
  `data-santa-icon`, `data-model-animated`, `data-journey-ready`, `data-view`, `data-basemap`),
  plus a console-error check between loss and restore.
- **Rationale**: Same code path as a real loss; outcomes are state, not timing.
- **Alternatives considered**: Dispatching synthetic `webglcontextlost` events: MapLibre would
  destroy its painter on a context that is still alive and never get a real restore; rejected.
