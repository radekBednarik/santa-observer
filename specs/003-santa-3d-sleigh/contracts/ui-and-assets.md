# Contract: Sleigh Model UI Hooks and Assets

**Feature**: `003-santa-3d-sleigh` | **Plan**: [../plan.md](../plan.md)

This feature adds no HTTP endpoint and no route-data change. It adds observable UI hooks (used by
end-to-end tests and for debugging, like the existing `data-view`, `data-quality` and
`window.__SANTA_RENDERED__`) and static assets served by the app.

## DOM attributes on the map container (`[data-testid="map"]`)

| Attribute               | Values                                       | Meaning                                                   |
| ----------------------- | -------------------------------------------- | --------------------------------------------------------- |
| `data-santa-model`      | `idle` \| `loading` \| `ready` \| `failed`   | Model presentation state (data-model.md).                 |
| `data-santa-model-shown`| `true` \| absent                             | The 3D model was drawn in the last frame (3D, visible).   |
| `data-santa-icon`       | `visible` \| `hidden`                         | Whether the flat sleigh picture is shown (FR-006).        |
| `data-model-animated`   | `true` \| `false`                            | Whether the last drawn frame was animated (quality high). |

Existing attributes (`data-view`, `data-quality`, `data-journey-ready`, `data-next-stop`) keep
their meaning.

## Window debug values

| Name                       | Type                                                         | Meaning                                                                                       |
| -------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `window.__SANTA_MODEL__`   | `{ lng, lat, headingDeg, sizePx, pose: number } \| undefined` | Placement used in the last drawn model frame; `pose` is the animation clip time (0 when still). |
| `window.__SANTA_MAP_PITCH__` | `number \| undefined`                                       | Map pitch in degrees after each follow update or view switch.                                  |

These are set only when the corresponding thing happens and are never read by the app itself.

## Static assets

| Path (under the base path)          | Type                 | Caching                         |
| ----------------------------------- | -------------------- | ------------------------------- |
| `assets/<name>-<hash>.glb`          | `model/gltf-binary`  | `public, max-age=31536000, immutable` (existing `/assets/` rule), gzip |
| `assets/<sleigh-layer chunk>.js`    | JavaScript           | same                            |

Rules:

- No `.glb` and no sleigh-layer chunk is requested before the 3D view is first shown (FR-011).
- All `.glb` files together are at most 1 048 576 bytes (FR-013).
- Every `.glb` has an entry in `apps/web/src/map/model/assets/CREDITS.md` and in the About dialog
  (FR-014).
- No request leaves the app's origin and base path for the model (FR-013, 002 sub-path rule).

## Content Security Policy

`connect-src` becomes `'self' blob: <MAP_CONNECT_SRC>` (was `'self' <MAP_CONNECT_SRC>`, 001
contracts/http-api.md): the model loader reads embedded textures from same-page `blob:` URLs.
Every other directive is unchanged.

## About dialog

A "3D model" credits list: one item per asset with title, author (linked to the source page,
opens in a new tab) and licence, plus the changes made.
