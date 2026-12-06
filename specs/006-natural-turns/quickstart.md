# Quickstart: Natural Turns Between Stops

## Prerequisites

`pnpm install` at the repo root (Node per `.nvmrc`).

## Automated checks

```sh
pnpm --filter @santa/core test   # leg geometry, continuity over the whole real route
pnpm --filter @santa/web test    # presenter easing, model roll
docker compose up -d --build --wait && pnpm e2e -- natural-turns   # composed stack, as in CI
pnpm verify && pnpm format:check
```

Expected: all green. The core continuity test samples the real 2026 route once per second and
asserts SC-001 (≤ 30° between samples), SC-002 (arrival times unchanged), SC-003 (arc within the
first quarter), SC-004 (heading within 2° of travel direction), SC-005 (|bank| ≤ 15°).

## Manual check

1. `pnpm dev`, open the app with a preview time a few seconds before a stop with a sharp course
   change (see the e2e spec for a fixed instant).
2. Follow Santa on the 3D globe at close zoom: he lands facing the way he came, stays still for the
   stop, takes off forward, banks and swings onto the new course; the travelled line shows the arc.
3. Turn on "Behind Santa": the camera turns gently after the stop instead of swinging hard.
4. Switch to 2D: the marker rotates along the arc the same way (no lean).
5. In the preview, jump an hour ahead: Santa appears at once at the new place and his direction
   rotates into place within half a second.
6. Preview the end of the night: landing at the North Pole keeps his direction.
