# Data Model: Day and Night on the Map (specs/015)

No persisted data, no API change. Runtime values only.

## SunPosition (`@santa/core`, `src/sun/sun.ts`)

| Field    | Type         | Notes                                                                                                     |
| -------- | ------------ | --------------------------------------------------------------------------------------------------------- |
| `lat`    | number (deg) | Subsolar latitude = solar declination, −23.44…+23.44                                                      |
| `lng`    | number (deg) | Subsolar longitude, normalised to (−180, 180]                                                             |
| `vector` | `[x, y, z]`  | Unit vector towards the sun in MapLibre's globe frame (`x = sin λ cos φ`, `y = sin φ`, `z = cos λ cos φ`) |

Derived by `sunPosition(utcMs)`, pure. Validation: finite input instant; output |lat| ≤ 23.5.

## Daylight level

`daylight(elevationDeg): number` in [0, 1]: 1 at ≥ 0°, 0 at ≤ −18°, smoothstep in between.
`sunElevationDeg(sun, lat, lng)` and `daylightAt(sun, lat, lng)` combine the two.

## ShadingPlan (`apps/web/src/map/daynight/shading.ts`)

Per basemap and quality, the uniforms of the two shading layers:

| Field                | Type        | Notes                                                   |
| -------------------- | ----------- | ------------------------------------------------------- |
| `baseNightAlpha`     | number      | Darkening of the base layer at full night               |
| `topNightAlpha`      | number      | Darkening of the top layer (≤ 0.40 → labels keep ≥ 60%) |
| `dayLift`            | number      | Alpha of the day-side lift colour (night map only)      |
| `dayLiftColor`       | `[r, g, b]` | 0–1                                                     |
| `nightColor`         | `[r, g, b]` | Dark blue tint                                          |
| `cityLights`         | boolean     | false in low quality                                    |
| `cityLightsStrength` | number      | Additive strength at full night                         |

## ModelLighting (`apps/web/src/map/daynight/modelLighting.ts`)

| Field                     | Type        | Notes                                                          |
| ------------------------- | ----------- | -------------------------------------------------------------- |
| `keyDir`                  | `[x, y, z]` | Unit sun direction in model space (+X left, +Y up, +Z forward) |
| `keyIntensity`            | number      | 0 at night, up to 1.6 by day                                   |
| `keyColor`                | hex number  | Warm near the horizon, white above 15°                         |
| `skyIntensity`            | number      | 2.2 day → 0.9 night (1.3 floor for `kind: 'home'`)             |
| `skyColor`, `groundColor` | hex number  | Hemisphere colours, day → moonlight                            |

Input: `(sun, lat, lng, headingDeg, kind: 'team' | 'home')`.

## DaylightTick (`apps/web/src/map/daynight/tick.ts`)

`daylightBucket(utcMs, quality): number` = `floor(utcMs / (quality === 'high' ? 60 000 : 300 000))`.
A new bucket (or a view/basemap/bringer/style change) triggers per-feature updates.

## Feature additions

- `santaFeature` / `homeFeature` properties gain `daylight: number`.
- Gift pops features gain `daylight: number`.
- `stops` features gain feature-state `daylight` (set for visited stops on each tick).
- `travelled` source gains `lineMetrics: true`; `travelled-glow` paint gains a `line-gradient`
  built by `glowGradient(path, sun)` (≤ 24 stops, alpha 0.35 day → 0.70 night).

## Config

`AppConfig.nightLightsUrl: string` (default the bundled asset under the base path;
env `VITE_NIGHT_LIGHTS_URL`), `AppConfig.nightLightsAttribution: string`.
