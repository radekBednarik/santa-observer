// Gift-count helpers (specs/007 research R2-R4): the world total is split between stops (scaled
// stop counts) and flight over land (over-land spans of each leg). Pure and exact.

/** Share of the world total delivered at stops; the rest is delivered in flight over land. */
export const STOP_SHARE = 0.5;

/** A stretch of a leg over land, as fractions of the leg's length `[start, end)`. */
export type LandSpan = readonly [number, number];

/**
 * Split `total` into whole numbers in proportion to `weights` (largest-remainder method), so the
 * result sums to `total` exactly. Ties go to the lower index; all-zero weights split evenly.
 * BigInt keeps `weight × total` exact beyond 2^53.
 */
export function scaleStopGifts(weights: readonly number[], total: number): number[] {
  if (weights.length === 0) throw new RangeError('scaleStopGifts: no weights');
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError(`scaleStopGifts: total must be a whole number >= 0, got ${String(total)}`);
  }
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) {
    throw new RangeError('scaleStopGifts: weights must be whole numbers >= 0');
  }
  const effective = weights.every((w) => w === 0) ? weights.map(() => 1) : weights;
  const sumW = effective.reduce((a, b) => a + BigInt(b), 0n);
  const t = BigInt(total);
  const parts = effective.map((w, index) => {
    const product = BigInt(w) * t;
    return { index, floor: product / sumW, remainder: product % sumW };
  });
  let leftover = t - parts.reduce((a, p) => a + p.floor, 0n);
  const order = [...parts].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  const result = parts.map((p) => p.floor);
  for (const part of order) {
    if (leftover === 0n) break;
    result[part.index] = (result[part.index] as bigint) + 1n;
    leftover -= 1n;
  }
  return result.map(Number);
}

/** Land fraction of the leg between its start and `upTo` (clamped to 0..1). */
export function spanOverlap(spans: readonly LandSpan[], upTo: number): number {
  const end = Math.min(1, Math.max(0, upTo));
  let land = 0;
  for (const [a, b] of spans) {
    if (a >= end) break;
    land += Math.min(b, end) - a;
  }
  return land;
}

/** Whether `at` (a fraction of the leg) lies inside a span, `[start, end)`. */
export function insideSpan(spans: readonly LandSpan[], at: number): boolean {
  return spans.some(([a, b]) => at >= a && at < b);
}
