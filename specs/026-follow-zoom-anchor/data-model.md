# Data Model: Zoom Stays on the Followed Gift-Bringer

No stored data. In-memory only:

**Camera control plan** (`cameraControls.ts`): `zoomAroundCenter` = Follow is on, in both views.
Other fields unchanged.

**Centre lock** (`follow.ts`)

| Field | Meaning |
|-------|---------|
| `centreFor(camera)` | Followed centre for a zoom, bearing and tilt; null when not following |
| `idleFrames` | Follow frames since MapLibre last drew a movement frame |

**Follow transitions in 2D**

| Input | Follow after |
|-------|--------------|
| Wheel, trackpad, pinch, double-click, double-tap, + / −, box | on |
| Mouse drag, one-finger drag, arrow key | off |

On the globe every one of these keeps Follow on (specs/005).
