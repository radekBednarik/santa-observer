# Research: Ambient Festive Music with Faint Bells

## R1 - Tracks and licences

- **Decision**: the eight tracks the user kept after listening. Licences read on the source pages on
  2026-12-23: CC BY 4.0 for Frozen Star and Frost Waltz (Kevin MacLeod), Midvinter (Scott Buckley),
  Winter Days (FSM Team); CC BY 3.0 for Snowy Winter's Night (Ted Kerr), Morning Frost (InspectorJ),
  Christmas Vibes and Winter (Alex-Productions).
- **Alternatives**: local AI generation (needs a listener to pick takes), own composition with sampled
  instruments (least likely to sound professional): both rejected by the user.

## R2 - Preparing the files

- **Decision**: trim silence at both ends (below -60 dB), bring each to -20 LUFS integrated with true
  peak at most -1.5 dBTP, drop metadata, encode as 160 kbit/s 44.1 kHz stereo MP3. ffmpeg, outside the
  repo; the commands are in quickstart.md. MP3 decodes in every target browser and is already on
  Cloudflare's asset-first list, so it is unmetered.
- **Rationale**: the originals range from -33.8 to -13.7 LUFS.
- **Alternatives**: Opus/WebM (Safari support in audio elements is newer and patchier); normalising at
  run time (more code, same result).

## R3 - Delivery

- **Finding**: `Range: bytes=0-1` on the live Cloudflare site returns 200 with the whole file and no
  Accept-Ranges. Safari needs 206 for media elements. Nginx on the Pi supports ranges.
- **Decision**: `fetch` the whole track, play a blob URL. Works the same on both hosts. Needs
  `media-src 'self' blob:` in the CSP. The next track is fetched 30 s before the current one ends.
- **Alternatives**: ranges in the Worker (every request metered, the user cares about this); decoding to
  AudioBuffer (about 100 MB of memory for the longest track); splitting into segments (seams).

## R4 - Mixing and iOS

- **Decision**: two audio elements, each through a MediaElementAudioSourceNode and a gain node, on the
  bells' audio context. Element volume is read-only on iOS, gain nodes are not. Every gesture, until
  playback works, calls `play()` on both elements: WebKit then lets them play later without a gesture.
  A `NotAllowedError` keeps listening for gestures.
- Crossfade 5 s, driven by the element's `timeupdate`, so nothing runs per frame.

## R5 - Levels

- Music gain 0.6: about -24.4 LUFS. The jingle clip's loudest half second is -20.8 dB, the little bell's
  -18.2 dB. The distance gain is 0.6 at the closest and about 0.19 when following on the globe, a 10 dB
  spread that would make the bells either too loud or inaudible.
- **Decision**: bell gain = 0.25 x sqrt(distance gain / 0.6). Bells sit about 9 dB under the music at the
  closest and about 14 dB under it when following; still silent from far away. Refreshment and encounter
  sounds keep the old distance gain.

## R6 - Bell pattern

- **Decision**: one pure pattern for both voices. In flight a phrase, then a pause drawn from 15 to 40 s
  after the phrase ends. Sleigh phrase: two copies of the 4.1 s clip, 2.4 s apart (6.5 s); event: one
  copy. Little bell phrase: one soft strike; arrival: three strikes 0.4 s apart; departure: one. Events
  are dropped within 15 s of the last bell. The first phrase comes at once; after a pause (hidden tab,
  sound off) the pattern waits a full pause first, so tab switching does not cause jingling.

## R7 - Measured in the browser (T021, 2026-12-23)

Chromium on the composed stack, analysers on the audio output, following on the globe:

- Music audible 0.7 s after the first key press.
- Bells -39 to -42 dB while ringing, music -26 to -32 dB at the same time; bells silent after 7 s.
- The next track is audible before the previous one has faded: no gap. A first version dipped by about
  8 dB in the middle of the crossfade; the fade-out was then slowed and the fade-in quickened.
- SC-001 is measured on localhost and calculated for 25 Mbit/s: the largest file (5.4 MB) needs about
  1.7 s more, so about 2.4 s in the worst case. The next track is requested 30 s ahead (SC-003).
