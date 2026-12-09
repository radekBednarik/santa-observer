# Contract: Home UI and test hooks (014)

## Map element attributes (`data-testid="map"`)

| Attribute | Values | Meaning |
|-----------|--------|---------|
| `data-home` | `drawn` / `hidden` | the 3D home was drawn in the last frame |
| `data-home-phase` | `parked` / `leaving` / `away` / `landing` | team relative to home (3D view) |
| `data-home-icon` | `visible` / `hidden` | 2D home picture shown (same rule as `data-santa-icon`) |

Attributes change only when the value changes (no per-frame DOM writes).

## `window.__SANTA_HOME__`

```ts
{ shown: boolean; bringer: 'santa' | 'jezisek'; kind: 'parked' | 'leaving' | 'away' | 'landing';
  progress: number; carrier: { x: number; y: number; z: number; yawRad: number } }
```

Updated each drawn 3D frame. `carrier` is the team's pose in the home frame (identity = flight).
While the team is at home, `view: { key, center: [lng, lat], bearing }` is where the follow camera
looks and the bearing that shows the home's front. `window.__SANTA_MAP_ZOOM__` is the map zoom
after each follow update.

## `window.__SANTA_HOME_PARTS__`

Names of the built home's parts, reported when the home is built or switched:
- Santa: `island`, `house`, `garage`, `garage-door`, `stables`, `stable-doors`, `chimney-smoke`,
  `windows`, `tree`, `tree-lights`, `elves`.
- Ježíšek: `cloud-island`, `stable`, `manger-glow`, `star`.

## `window.__SANTA_MODEL__`

Unchanged; while the team is at home its `lng/lat` are the home point.

## 2D map

- Source `home`, layer `home` (symbol) directly below `santa`, picture `home` (Santa) or
  `home-stable` (Ježíšek), served from `<base>/icons/home.svg` and `<base>/icons/stable.svg`.
