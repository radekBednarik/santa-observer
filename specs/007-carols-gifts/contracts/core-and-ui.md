# Contracts: Carols, a World-Sized Gift Count and Falling Gifts

## `@santa/core`

```ts
// route/schema.ts
RouteSchema.schemaVersion: 2
RouteSchema.worldPopulation: { count: number /* int ≥ 1 */; source: string }
RouteSchema.landSpans: (readonly [number, number])[][]   // stops.length + 1 legs

// journey/state.ts
interface JourneyState {
  // ...existing fields
  giftsDelivered: number; // stops + in-flight (pure, integer, non-decreasing)
  overLand: boolean;      // NEW
}

// journey/gifts.ts (NEW, pure helpers used by state.ts and the generator)
export const STOP_SHARE = 0.5;
export function scaleStopGifts(weights: readonly number[], total: number): number[]; // largest remainder
export function spanOverlap(spans: readonly (readonly [number, number])[], upTo: number): number; // fraction of leg on land in [0, upTo]
export function insideSpan(spans: readonly (readonly [number, number])[], at: number): boolean;

// prefs/prefs.ts
interface ViewPreferences { /* ... */ sound: boolean } // default true
```

## Web app

| Element / hook                  | Contract                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `[data-testid="sound-button"]`  | `<button aria-pressed={soundOn} aria-label="Sound">`. Beside Follow Santa (on phones: the compass row, left of the compass) and in the status view. Hidden when audio is unsupported. |
| `window.__SANTA_AUDIO__`        | `{ supported, unlocked, enabled, playing, gain, targetGain, distanceKm \| null, track \| null }`, updated each frame |
| `window.__SANTA_GIFTS__`        | `{ active: number, released: number }` from the 3D layer each drawn frame; `active` = 0 in 2D        |
| `[data-testid="info-gifts"]`    | Unchanged element; value now includes in-flight gifts                                                 |
| About dialog                    | Lists carol credits (title, performer, source link, licence) and the population and coastline sources |

## Audio modules (`apps/web/src/audio/`)

```ts
// volume.ts (pure)
export const NEAR_KM = 1600, FAR_KM = 40000, MAX_GAIN = 0.6, STATUS_VIEW_GAIN = 0.3;
export interface CameraView { center: { lng: number; lat: number }; zoom: number; pitch: number; bearing: number }
export function cameraDistanceKm(view: CameraView, santa: { lat: number; lon: number }): number;
export function gainForDistance(km: number): number; // 0..MAX_GAIN, non-increasing

// policy.ts (pure)
export function shouldPlay(input: { supported: boolean; unlocked: boolean; enabled: boolean;
  visible: boolean; phase: JourneyPhase }): boolean;

// carolPlayer.ts (Web Audio wiring; fakeable factory for tests)
export interface CarolPlayer {
  unlock(): void;            // every gesture until state.ready: creates the graph once, resumes and primes
  setPlaying(on: boolean): void; // a refused play() waits for a gesture or 1 s before retrying
  setGain(g: number): void;
  pauseNow(): void;          // page hidden: stop without the fade
  dispose(): void;           // pause, clear src, close the context
  readonly state: { supported: boolean; unlocked: boolean; ready: boolean; playing: boolean;
    track: string | null; failed: boolean } }
export function createCarolPlayer(urls: readonly string[], deps?: AudioDeps): CarolPlayer;
```

## 3D gifts (`apps/web/src/map/model/gifts.ts`, pure)

```ts
export function emissionRate(state: Pick<JourneyState, 'phase' | 'overLand'>, reduced: boolean): number;
export function releasesBetween(prevSimMs: number | null, nowSimMs: number, rate: number): number; // 0..4; 0 on a backward step or a step > 60 s
export function spawnGift(rng: () => number, inFlight: boolean, reduced: boolean): GiftSpec;
export function giftPose(gift: GiftSpec, ageS: number): GiftPose | null; // { position, spinAngle, scale, opacity }; null once expired
export function giftPoseInto(gift: GiftSpec, ageS: number, out: MutableGiftPose): boolean; // allocation-free
export function createPose(): MutableGiftPose;
export function mulberry32(seed: number): () => number;
export function createGiftPool(capacity: number): {
  release(gift: GiftSpec, nowMs: number): void; // ignored when full
  count(nowMs: number): number;                 // living gifts, frees expired slots
  forEachSlot(nowMs: number, visit: (slot: number, gift: GiftSpec | null, ageS: number) => void): void;
  active(nowMs: number): { slot: number; gift: GiftSpec; ageS: number }[]; // allocates: tests only
  clear(): void;
  readonly released: number;
};
// Sleigh layer options: getNowUtc(): number | null (journey instant), isReducedMotion(): boolean.
```
