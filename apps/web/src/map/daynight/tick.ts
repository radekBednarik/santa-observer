// When the per-feature day/night work runs (specs/015 research R10): the shading and the model
// lights follow the displayed instant every frame, but gift dimming, the lights' glow, the
// atmosphere's sun and the markers' daylight are refreshed once per bucket of displayed time.
import type { Quality } from '../quality.ts';

const BUCKET_MS: Record<Quality, number> = { high: 60_000, low: 300_000 };

/** The bucket a displayed instant falls in; a new bucket means a new daylight tick. */
export function daylightBucket(utcMs: number, quality: Quality): number {
  return Math.floor(utcMs / BUCKET_MS[quality]);
}
