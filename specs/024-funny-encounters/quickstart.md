# Quickstart: Funny Encounters

1. Regenerate the data: `pnpm --filter @santa/route-data encounters` (prints the list; every kind
   at least once).
2. Unit tests: `pnpm test` (core encounter state, planner, poses, zoom, cues, panel text).
3. Run the stack: `docker compose up -d --build`, open
   `http://localhost:8080/santa/?at=<ISO instant inside an encounter>` (instants from step 1).
   - Globe: the figure is beside the sleigh; Follow eases the camera in and back out.
   - 2D: an icon beside the marker.
   - Panel: caption headline; "Encounters" count opens the log.
4. e2e: `pnpm --filter @santa/web e2e encounters` (both views, each kind's 3D/2D presence,
   countdown hides the kind, log contents, panel height unchanged).
