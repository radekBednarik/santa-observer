# Data Model: Map Graphics Lifecycle

## Map state (`useMaplibre`)

| Field | Meaning |
|-------|---------|
| `styleReady` | The style can be used (`addLayer`, `setFeatureState`, ...). False before the first `style.load` and from `webglcontextlost` until the next `style.load`. |
| `styleGeneration` | Number of `style.load` events so far (0 before the first). Bumps on every rebuild. |

## 3D team presentation (specs/003, unchanged states)

| Event | Transition |
|-------|------------|
| Graphics lost (new) | `idle`, `loading`, `ready` -> `idle` with a new state object, no layer; `failed` stays `failed` |
| Style rebuilt | Journey effect runs `sync()` (flat picture) then `start()` (3D: `idle` -> `loading` -> `ready`) |
