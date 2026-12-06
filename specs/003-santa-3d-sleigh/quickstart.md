# Quickstart: Validate the 3D Sleigh Team

Prerequisites: Docker with Compose v2, Node 26, `pnpm install`.

## 1. Unit tests

```bash
pnpm --filter @santa/web test
```

Expected: placement (globe/mercator frames, heading, poles, date line, transition blend), size
formula, horizon test, team layout (9 reindeer, Rudolph alone in front, 4 pairs), animation
parameters per quality, presentation state machine, follow pitch rules and the asset budget
(≤ 1 MB, every file credited) all pass.

## 2. Look at it

```bash
pnpm dev        # http://localhost:5173/santa/
```

Open `http://localhost:5173/santa/`, start a preview of the journey with the in-app Preview
controls (outside Christmas), switch to 3D and turn on Follow Santa.

Expected: the camera tilts; Santa in his sleigh, eight reindeer in four pairs and Rudolph in front
with a glowing, pulsing red nose fly along Santa's heading. Zooming in makes the team larger.
Switching to 2D shows the flat sleigh picture and no tilt. With the OS "reduce motion" setting on,
the team is still and the nose glows steadily.

## 3. Deployed stack and end-to-end suite

```bash
docker compose up -d --build --wait
pnpm e2e        # baseURL http://localhost:8080/santa/
```

Expected: the whole suite passes, including `sleigh-model.spec.ts` (model ready in 3D at Santa's
position, no `.glb` request in 2D, fallback picture when the `.glb` is blocked, still pose under
reduced motion, 50° follow pitch kept after a drag).

## 4. Budget and credits

```bash
du -cb apps/web/src/map/model/assets/*.glb | tail -1    # ≤ 1048576
cat apps/web/src/map/model/assets/CREDITS.md            # every file listed, CC0 or project-made
```

## 5. Frame rate (SC-003)

```bash
E2E_PERF=1 pnpm e2e -- sleigh-model.spec.ts   # opt-in: quality must stay high with the animated model
```

Recorded 2026-12-06: passes in headless Chromium with software WebGL (SwiftShader) on the
development machine, so the quality monitor (which switches to low below 24 fps) kept full
quality with the animated team. A check on a real mid-range phone and laptop GPU was not possible
in this autonomous run and remains to be done by hand: open the 3D view with Follow Santa and
confirm smooth motion (≥ 30 fps phone, 60 fps laptop).
