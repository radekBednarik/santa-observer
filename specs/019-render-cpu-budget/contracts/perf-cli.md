# Contract: processor-load measurement command

Run from `apps/web` against a running copy of the app:

```sh
pnpm perf [--url <app url>] [--runs <n>] [--seconds <s>] [--warmup <s>]
          [--scenario <name,...>] [--hz <rate>] [--width <px>] [--height <px>] [--json <file>]
```

| Option | Default | Meaning |
|---|---|---|
| `--url` | `http://localhost:4173/` | the app's address, prefix included, ending with `/` |
| `--runs` | 5 | runs per scenario; the median is reported |
| `--seconds` | 8 | traced seconds per run |
| `--warmup` | 6 | seconds between the journey being ready and the trace |
| `--scenario` | all | comma-separated names from the table below |
| `--hz` | none (the browser's own 60 Hz) | simulate a display at this refresh rate: animation frames run on a timer at that rate |
| `--width`, `--height` | 640, 400 | viewport |
| `--json` | none | also write the results as JSON |

Scenarios (fixed journey moments through a routed `/api/time`, stubbed tiles, night basemap,
follow on, sound off):

| Name | View | Moment (UTC) | Snow |
|---|---|---|---|
| `2d-early` | 2D | 2026-12-24 12:30 | off |
| `2d-late` | 2D | 2026-12-25 06:00 | off |
| `3d-early` | 3D | 2026-12-24 12:30 | off |
| `3d-late` | 3D | 2026-12-25 06:00 | off |
| `2d-late-snow` | 2D | 2026-12-25 06:00 | on |

Output: one line per scenario:

```text
<name> main <ms/s> workers <ms/s> total <ms/s> (spread <pct> %) <fps> fps stops <n>
```

- `main`: processor time per second of the page's main thread (median of runs).
- `workers`: the same for the page's Web Workers (the map's background threads).
- `total`: the median of the per-run sums.
- `spread`: (max - min) / median of the per-run totals, in percent.
- `fps`: journey updates per second (median).
- `stops`: cities visited at the measured moment (sanity check).

Exit code 0 on success; a scenario that cannot load (journey never ready, 3D figure never ready)
fails the command with a message naming it.
