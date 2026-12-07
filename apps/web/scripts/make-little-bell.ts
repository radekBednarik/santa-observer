// Synthesises the little silver bell rung for Ježíšek (specs/012 FR-016, research R6) and writes
// src/audio/assets/little-bell.wav. Made for this app and dedicated to the public domain (CC0 1.0),
// so no recording has to be downloaded or licensed. Deterministic: run it again to get the same
// bytes.
//
//   node apps/web/scripts/make-little-bell.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 22_050;
const DURATION_S = 1.6;
const ATTACK_S = 0.003;
/** A small hand bell: an inharmonic set of partials, the higher ones fading faster. */
const FUNDAMENTAL_HZ = 1568;
const PARTIALS = [
  { ratio: 1, gain: 1, decayS: 1.2 },
  { ratio: 2.32, gain: 0.55, decayS: 0.6 },
  { ratio: 4.25, gain: 0.32, decayS: 0.35 },
  { ratio: 6.63, gain: 0.18, decayS: 0.2 },
] as const;
/** Peak level, leaving headroom for overlapping strikes. */
const PEAK = 0.7;

export function littleBellSamples(): Float32Array {
  const count = Math.round(SAMPLE_RATE * DURATION_S);
  const samples = new Float32Array(count);
  let peak = 0;
  for (let i = 0; i < count; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / ATTACK_S);
    // A short fade at the very end so the clip never clicks off.
    const tail = Math.min(1, (DURATION_S - t) / 0.05);
    let value = 0;
    for (const { ratio, gain, decayS } of PARTIALS) {
      // A slight beat between two close copies gives the shimmer of real metal.
      const f = FUNDAMENTAL_HZ * ratio;
      const shimmer = 0.5 * (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * (f + 2.5) * t));
      value += gain * Math.exp(-t / decayS) * shimmer;
    }
    samples[i] = value * attack * tail;
    peak = Math.max(peak, Math.abs(samples[i] ?? 0));
  }
  for (let i = 0; i < count; i++) samples[i] = ((samples[i] ?? 0) / peak) * PEAK;
  return samples;
}

/** 16-bit mono PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
  });
  return bytes;
}

if (import.meta.main) {
  const out = fileURLToPath(new URL('../src/audio/assets/little-bell.wav', import.meta.url));
  writeFileSync(out, encodeWav(littleBellSamples(), SAMPLE_RATE));
  console.log(`Wrote ${out}`);
}
