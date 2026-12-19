# Contract: sky test hook and attributes

For tests and debugging only, like `window.__SANTA_DAYNIGHT__` (specs/015). Present in every
build; read-only.

## `window.__SANTA_SKY__`

```ts
interface SantaSkyDebug {
  /** True if the last frame drew the sky (globe view, stars loaded). False on the flat map. */
  drawn: boolean;
  /** Stars on the GPU (0 until the catalogue has loaded). */
  stars: number;
  /** The plan in force. */
  plan: { stars: boolean; milkyWay: boolean; twinkle: boolean };
  /** True once the Milky Way texture is on the GPU. */
  milkyWayReady: boolean;
  /** Sidereal angle (degrees) used by the last frame. */
  siderealDeg: number | null;
  /**
   * Where the last frame put a named bright star, in CSS pixels from the map's top-left, with its
   * visibility (0 behind Earth … 1 in open space), or null if behind the camera / not drawn.
   * Names: Sirius, Canopus, Arcturus, Vega, Capella, Rigel, Procyon, Betelgeuse, Altair, Aldebaran,
   * Antares, Spica, Polaris, Deneb.
   */
  /** Stars of the last frame with visibility > 0 inside the map, computed on demand (SC-001). */
  countVisible(): number;
  locate(name: string): { x: number; y: number; visibility: number } | null;
}
```

`locate` uses the same `skyMath` functions and the same matrix, sidereal angle and catalogue entry as
the frame just drawn (it does not read the GPU).

## Map container attributes

- `data-layer-order` (existing) includes `sky` first when the layer is in the style.
