# Quickstart: validating believable encounters

Prerequisites: `pnpm install`, Docker.

1. Units: `pnpm --filter @santa/web test`.
2. Stack: `docker compose up -d --build`, then `pnpm e2e encounters refreshments follow`.
3. By eye, with the clock inside an event (the e2e fixture `setJourneyTime`), on the 3D globe while
   following, at 1440x900 and 390x844:
   - air drop and pit stop: the gift-bringer fills about half of the shorter side, scene centred;
   - jets: curved, fading, puffy trails; jets weave;
   - parallel world, both gift-bringers: heads of equal size; Santa comes with nine reindeer;
   - stork, geese, angels: curved wings at different moments of the beat.
4. Drag, turn and wheel during a close-up: the scene stays large; after the event it eases back.
5. Emulate reduced motion: no close-up, everything still.
6. Cost: `pnpm --filter @santa/web perf` side by side with `main`, outside events.
