# Results: Automatic Landmark Tiles

## Processor time (SC-006: at most +5 %)

`pnpm perf --width 1280 --height 720 --runs 1 --seconds 12`, scenarios `3d-landmarks-off` and
`3d-landmarks-on` (over the Mediterranean, more than ten landmarks in view), builds taken in turns, 11
rounds, median of main thread plus workers. Runs taken one after the other are useless here: the same
build measured 103.6 and 133.6 ms/s.

| Variant                                          | Median     | Against off in the same round |
| ------------------------------------------------ | ---------- | ----------------------------- |
| Round 1: off                                     | 107.5 ms/s | -                             |
| Ring as a DOM marker, CSS pulse                  | 119.1 ms/s | +12.5 (11.6 %)                |
| Ring drawn by the map, pulse stepped every 80 ms | 116.2 ms/s | +7.9 (7.3 %)                  |
| Ring drawn by the map, no pulse                  | 111.7 ms/s | +3.8 (3.5 %)                  |
| Round 2: off                                     | 111.7 ms/s | -                             |
| Pulse stepped every 200 ms                       | 116.8 ms/s | +8.2 (7.3 %)                  |
| **Pulse by paint transitions (shipped)**         | 114.2 ms/s | **+3.1 (2.8 %)**              |

The second round was noisier (quartiles of `off`: 106.9 to 117.2), so the shipped variant's exact share
is uncertain; it was the cheapest in its round.
