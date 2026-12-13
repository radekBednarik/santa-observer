# Results: Render CPU Budget

Measured on 2026-12-13 with `pnpm --filter @santa/web perf` ([contracts/perf-cli.md](contracts/perf-cli.md)):
headless Chromium 1255 with SwiftShader on WSL2 (32 cores), 640x400, 5 runs of 8 s after 6 s of
warm-up per scenario, median. Each build was served from its own frozen copy (`vite preview`), so
every comparison is between two builds measured on the same machine on the same afternoon.
"Total" = processor time per second of the page's main thread plus the map's Web Workers;
graphics work (software WebGL in the GPU process) is excluded (research R2).

| Build | Commit | Contents |
|---|---|---|
| baseline | `b116d05` (`main`) | before this feature |
| US1 | `a7a7f88` | + frame cap |
| US2 | `e428dd9` | + flown path re-sent only when a leg ends |
| US3 | `596ecc6` | + Santa's DOM marker (and the review fixes of US2 and US3) |

## Repeatability (SC-005)

`2d-late`, baseline, two separate 5-run measurements: **286.0** and **288.1** ms/s (spread within
each 2 %). The two medians differ by 0.7 %, well below the 10 % bar.

## US1: frame cap (target: 2D late on a 144 Hz display, `--hz 144`)

| Scenario | Baseline total | fps | US1 total | fps | Change |
|---|---:|---:|---:|---:|---:|
| `2d-late`, 144 Hz | 532.9 | 143.8 | 306.2 | 60.1 | **-42.5 %** |
| `2d-late-snow`, 144 Hz | 411.6 | 105.3 | 275.9 | 50.2 | **-33.0 %** |
| `2d-late`, 60 Hz (FR-003) | 286.0 | 60.1 | 277.6 | 60.0 | -2.9 % (no frame lost) |

**Kept** (at least 10 % on its target scenario). On a 60 Hz display the cap drops no frame (60.0
updates per second). With snow on, the software-drawn snow canvas makes this machine too slow
for a full 60 (the baseline itself reached only 105 of 144 there); 50 to 52 updates per second
is a limit of the test machine, not of the cap. The 30 fps low-quality cap is covered by unit
tests (`frameGate.test.ts`, `ticker.test.ts`).

## US2: path updates (target: 2D and 3D late, 60 Hz, against US1)

| Scenario | US1 total | US2 total | Change |
|---|---:|---:|---:|
| `2d-late` | 277.6 | 240.4 | **-13.4 %** |
| `3d-late` | 231.3 | 190.2 | **-17.8 %** |

**Kept.** Workers: 111.4 to 86.6 ms/s in 2D, 47.8 to 22.5 ms/s in 3D.

## US3: Santa's marker (target: 2D late, 60 Hz, against US2)

| Scenario | US2 total | US3 total | Change |
|---|---:|---:|---:|
| `2d-late` | 240.4 | 94.2 | **-60.8 %** |
| `3d-late` | 190.2 | 183.4 | -3.6 % (the 3D figure hides the flat marker there) |

**Kept.** Workers in 2D: 86.6 to 7.8 ms/s. The US3 build also holds the US2 review fix (Santa's
hidden glow no longer restyled 4x/s), a small part of this difference.

## Shipped build against the baseline (T028)

| Scenario | Baseline total | fps | Shipped total | fps | Change |
|---|---:|---:|---:|---:|---:|
| `2d-early` | 237.8 | 60.1 | 86.3 | 60.1 | -63.7 % |
| `2d-late` | 286.0 | 60.1 | 94.2 | 60.1 | -67.1 % |
| `3d-early` | 190.4 | 49.0 | 168.9 | 49.5 | -11.3 % |
| `3d-late` | 227.0 | 44.2 | 183.4 | 45.1 | -19.2 % |
| `2d-late-snow` | 263.8 | 60.1 | 88.2 | 60.1 | -66.6 % |
| `2d-late`, 144 Hz | 532.9 | 143.8 | 120.4 | 60.0 | **-77.4 %** |
| `2d-late-snow`, 144 Hz | 411.6 | 105.3 | 120.2 | 51.8 | -70.8 % |

The 3D scenarios stay below 60 fps here because SwiftShader draws the 3D figure on the processor;
the remaining 3D main-thread time is mostly three.js issuing that drawing.

## Visual check (SC-004)

Screenshots of the baseline and the shipped build, side by side, late in the journey (2D Santa,
2D Ježíšek, 2D Santa by day, 3D Santa, 3D Ježíšek): same path, same lights and stardust, same
glow, same marker position, heading, size and night dimming; the globe shows the 3D figure in
both. Known, accepted differences (near-identical, owner decision):

- The lights or stardust pattern restarts at the junction of the flown legs and the current leg,
  and Ježíšek's glow is a little stronger on the half-disc where the two parts' round caps overlap.
- The flat marker is drawn above the map canvas, so it is above the flat refreshment helper and
  badge instead of under them (they sit beside the marker), and it no longer appears in the
  style's layer order.
