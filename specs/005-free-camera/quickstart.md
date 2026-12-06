# Quickstart: Free Camera on the Globe

## Automated

```bash
pnpm install
pnpm turbo run lint typecheck test          # unit tests (prefs, store, follow, orbit, camera plan)
pnpm --filter @santa/web exec playwright test e2e/free-camera.spec.ts e2e/follow.spec.ts
```

Expected: all pass; `follow.spec.ts` 2D cases unchanged.

## Manual (dev server, preview mode for a moving Santa)

1. `pnpm --filter @santa/web dev`, open the app, switch to 3D, start Preview, turn on Follow Santa.
2. Left-drag sideways and up/down: the globe turns and tilts around Santa; Santa stays centred;
   Follow Santa stays pressed; the angle is kept as Santa moves (US1, SC-001/SC-002).
3. Wheel / pinch: zoom changes around Santa; following stays on.
4. Focus the map, press arrow keys: orbit by 15°/10° steps.
5. Turn Follow off: left drag pans; right-drag / Ctrl-drag / two-finger gestures turn and tilt
   (US2). The compass needle follows; activating it returns to north-up and flat.
6. Turn on "Behind Santa": following turns on; the view turns so Santa heads up the screen and
   follows course changes smoothly (US3). Tilt/zoom keep it on; a sideways drag beyond a few
   degrees or the compass turns it off while following stays on.
7. Switch to 2D: flat, north-up; "Behind Santa" and the compass are hidden; dragging the map
   stops following as before (FR-014). Back to 3D: flat north-up, follow tilts again, chase
   resumes if it was on.
