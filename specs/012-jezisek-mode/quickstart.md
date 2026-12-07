# Quickstart: Ježíšek Mode

## Prerequisites

`pnpm install` at the repo root (Node 24, pnpm as pinned).

## Automated checks

```bash
pnpm turbo run lint typecheck test           # unit tests incl. bringerRoute, prefs, littleBell, stardust
pnpm --filter @santa/web exec playwright test e2e/jezisek.spec.ts
pnpm --filter @santa/web exec playwright test # full e2e: Santa behaviour unchanged (FR-022)
```

## Manual validation

1. `pnpm --filter @santa/web dev`, then open the app. A first visit shows Santa (US1-1).
2. Choose **Ježíšek** in the Gift-bringer switch. The figure, trail, gifts, texts and theme change
   without a reload, and the camera stays (US1-2, SC-002).
3. Reload. Ježíšek is still chosen (US1-3).
4. Start the preview. The countdown and the preview range follow Ježíšek's evening schedule. At a
   stop, the arrival time shown is about 18:00 local (US2).
5. On the 3D globe, zoom in. Check the child, halo, cloud, two angels and the glow, with no sleigh
   (US3). Check that gifts float down while he is over land and at stops.
6. Check that the flown path is a white-gold ribbon with drifting sparkles. With reduced motion
   emulated, the sparkles are still (US4).
7. With sound on: soft rings in flight and 3 strikes on arrival. The speaker button reads
   "Bell on" (US5).
8. Switch back to Santa. Everything is as before this feature.

## Expected debug values

See [contracts/ui-and-prefs.md](./contracts/ui-and-prefs.md) "Test hooks".
