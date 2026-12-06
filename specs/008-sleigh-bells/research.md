# Research: Sleigh Bells Instead of Carols, and a Favicon

## R1 - Sleigh-bell recording

- **Decision**: Wikimedia Commons `File:Sleigh bells.wav`
  (<https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav>), CC0 1.0, own work by
  User:The Midnite Wolf ("Sleigh bells recorded through an AKG C414 microphone"). 9.8 s, mono,
  44.1 kHz, 24-bit. Cut the clean, loudest shake starting at 6.545 s, 0.8 s long; 5 ms fade-in,
  0.45 s linear fade-out on the tail, peak-normalised to 0.89, written as 16-bit mono 44.1 kHz WAV
  (about 70 KB). Script: `scripts/cut-sleigh-bell.py` (Python stdlib only).
- **Rationale**: CC0 needs no attribution, but we credit anyway (as for the carols). WAV decodes in
  every target browser through `decodeAudioData`; at 70 KB compression is not worth a lossy codec
  or a build tool.
- **Alternatives**: Freesound CC0 (needs an account to download, harder to reproduce); synthesised
  bells (rejected by the user); a looped longer recording (rejected: fixed rhythm, loop seam).

## R2 - Playback engine

- **Decision**: `AudioBufferSourceNode` per shake, scheduled on `AudioContext.currentTime` with a
  timer-driven look-ahead ("A Tale of Two Clocks" pattern): tick every 50 ms, schedule shakes whose
  time is before `now + 0.2 s`. Per-shake gain node for accent; one master gain for distance volume
  (unchanged smoothing constant 0.15 s).
- **Rationale**: Sample-accurate rhythm independent of frame rate and of the journey ticker. The
  media-element path from 007 was needed for long streamed tracks; a 70 KB buffer avoids it and
  avoids the iOS element priming.
- **Alternatives**: Scheduling from the frame ticker (jitter with frame drops, stops when frames
  stop); one `HTMLAudioElement` per shake (latency, not sample accurate).

## R3 - Rhythm and determinism

- **Decision**: Pure `planShake(mode, previousTime, now, rng, index)` returns the next shake
  `{ time, gain, rate }`. Trot: base interval 0.44 s, jitter ±6%, accent 1.0 on even beats and 0.72
  on odd, gain jitter ±8%, playback rate 0.96-1.04. Idle: interval uniform in 1.8-4.2 s, gain
  0.3-0.45, rate 0.94-1.02. Silent: none. Generator: mulberry32, seeded (production seed from the
  clock once at start; tests pass a fixed seed).
- **Rationale**: 2.3 shakes/s sits in the 1.5-3 band (FR-003, SC-001: about 136 per minute); idle
  mean of 3 s satisfies "no more than one every 1.5 s" (FR-004). A shake planned in the past is
  clamped to `now`, so after a pause the beat resumes without a burst; a mode change replans from
  `now`, and with 0.2 s look-ahead plus 50 ms tick the switch takes effect in under 0.3 s (< 1 s).
- **Alternatives**: `Math.random` (not reproducible in tests; Constitution I asks for seeded
  input).

## R4 - Favicon

- **Decision**: Hand-made SVG (64 x 64 viewBox): red hat body with a dark outline, white fur band
  and white pompom. `apple-touch-icon.png` at 180 px rendered from it with Playwright's Chromium
  (`scripts/render-touch-icon.mjs`, already a dev dependency), opaque dark-green background as iOS
  expects. `index.html` links use `%BASE_URL%` so they work under the `/santa/` sub-path.
- **Rationale**: SVG favicons work in the latest Chrome, Firefox and Safari; no image licence.
- **Alternatives**: `.ico` (legacy, not needed for the browser matrix); a web app manifest (out of
  scope per clarification).

## R5 - CI time limit

- **Decision**: `timeout-minutes: 60` on the `e2e` job in `.github/workflows/ci.yml` (the only job
  with a limit).
