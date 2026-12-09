# Contract: Day and Night (specs/015)

Internal module contracts plus the observable UI/test hooks. No HTTP API change except one
optional config field.

## `@santa/core` – sun

```ts
interface SunPosition { lat: number; lng: number; vector: readonly [number, number, number] }
function sunPosition(utcMs: number): SunPosition;              // pure; |lat| ≤ 23.5
function sunElevationDeg(sun: SunPosition, lat: number, lng: number): number; // −90…90
function daylight(elevationDeg: number): number;               // 1 at ≥0°, 0 at ≤−18°, smoothstep
function daylightAt(sun: SunPosition, lat: number, lng: number): number;
```

Guarantees: subsolar point within 0.1° of Astronomy Engine for 2000–2100; sunrise/sunset found by
`sunElevationDeg = 0` within 1 minute of Astronomy Engine for reference cities.

## `apps/web/src/map/daynight`

```ts
function shadingPlan(basemap: Basemap, quality: Quality): ShadingPlan;      // data-model.md
function daylightBucket(utcMs: number, quality: Quality): number;
function glowGradient(path: readonly LngLat[], sun: SunPosition): ExpressionSpecification;
function lightPositionForSun(sun: SunPosition): [number, number, number];   // style light, anchor map
function modelLighting(sun: SunPosition, lat: number, lng: number, headingDeg: number,
                       kind: 'team' | 'home'): ModelLighting;
function createDayNightLayer(options: {
  id: string; role: 'base' | 'top';
  getNowUtc(): number | null; getPlan(): ShadingPlan; nightLightsUrl: string;
}): CustomLayerInterface & { setPlan(plan: ShadingPlan): void };
```

## Layer order (style)

`land` → `satellite` → `water` → `park` → **`daynight-base`** → `country-border` → `country-label`
→ `city-label` → **`daynight-top`** → journey layers (`travelled-glow`, `travelled`, `stops`,
`visited-gifts`, `gift-pops`, `area`, `home`, `santa`) → `santa-model` (3D).

## Observable hooks (e2e)

- Map container `data-subsolar="<lat>,<lng>"` (1 decimal), updated on each daylight tick.
- Map container `data-layer-order`: the style's drawing order, custom layers included (set on attach).
- In low quality no request is made for `textures/night-lights.jpg`.
- `window.__SANTA_DAYNIGHT__`: what the last daylight tick applied – the glow's `line-gradient`,
  the style light position (halo) and the visited gifts' daylight by stop index.
- `window.__SANTA_LIGHTING__`: `{ team?, home? }` key and sky light intensities drawn last frame.

## Config (`GET <BASE_PATH>/config.json`)

Optional `nightLightsUrl` (string, image URL, equirectangular, grayscale) and
`nightLightsAttribution` (string). Defaults: the bundled asset and "Night lights: NASA Black Marble".
