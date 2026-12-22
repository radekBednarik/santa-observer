# Quickstart: Zoom Stays on the Followed Gift-Bringer

```bash
pnpm --filter @santa/web test
docker compose up -d --build
pnpm --filter @santa/web e2e follow-zoom follow
```

By hand, at http://localhost:8080/santa/ with Watch preview running:

1. 3D globe, Follow on, pointer near a corner, scroll in and out: the gift-bringer stays put.
2. The same on the 2D map; Follow stays on.
3. Follow off, both views: the place under the pointer stays under it.
4. 2D, Follow on: drag, or press an arrow key; Follow turns off.
5. Phone: pinch off-centre in both views with Follow on.

Rules: [contracts/camera-input.md](./contracts/camera-input.md).
