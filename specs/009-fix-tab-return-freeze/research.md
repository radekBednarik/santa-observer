# Research: Animations Keep Running After Returning to the Tab

## R1. What freezes the animations

- **Decision**: The freeze is the low-quality still pose. `animationFrame('low', t)` returns a
  constant frame (no gallop, bob or glow pulse) and `quality.ts` makes the slow-frame verdict
  permanent ("one-way, so it never flaps"). The monitor skips the first window after page load
  (warm-up) and pauses while hidden, but the first window after a return is judged. On return the
  follow camera jumps to Santa's new position, so tiles and satellite imagery load and frames are
  slow for seconds: the same work the load-time warm-up excludes.
- **Rationale**: It is the only mechanism that stops all of the team's motion while Santa still
  moves; it is permanent until reload; and it is reached exactly in the reported flow. Other
  per-frame consumers were checked: the ticker reschedules frames and forces a refresh on return,
  the follow controller caps its frame step, the turn presenter clamps the elapsed time, gifts and
  bells resume, and the trusted clock re-syncs.
- **Alternatives considered**: WebGL context loss in the background (the sleigh layer then fails
  for good). Real, but its symptom is the 3D team being replaced by the flat picture, not a frozen
  team; out of scope per spec.

## R2. How to fix

- **Decision**: Add `resume()` to the quality monitor, called on `visibilitychange` to visible. It
  withdraws a slow-frame verdict (notifying listeners if quality changes), marks the monitor as not
  warmed up and restarts the window, so the next window is unjudged and the following one is judged
  normally.
- **Rationale**: Covers both the busy-return case (warm-up) and any earlier verdict caused by
  circumstances that are gone (throttled background frames, a one-off burst), matching the
  user's requirement that a reload is never needed. Re-judging follows the existing rules, so a
  really slow device returns to low within about 10 s.
- **Alternatives considered**:
  - Only re-warm-up on return, keep earlier verdicts: leaves a reload as the only remedy when the
    verdict was reached before the tab was left (e.g. throttled frames while in the background).
  - Pause the judgement on window blur as well: frames of a visible, unfocused window are real,
    and this would not undo an existing verdict.
  - Make the verdict recover whenever frames are fast again: the monitor was made one-way on
    purpose to avoid flapping while watching (FR-005).

## R3. Deterministic e2e

- **Decision**: Hide and show the page by overriding `document.visibilityState` and dispatching
  `visibilitychange`; produce frames with `page.clock.pauseAt` plus repeated
  `page.clock.fastForward(stepMs)`, which runs one animation frame per step with the fake
  `performance.now()` advanced by `stepMs`. 33 ms steps are healthy, 100 ms steps are slow.
- **Rationale**: Playwright's installed clock fakes timers, `requestAnimationFrame` and
  `performance`, so frame intervals are exact regardless of CI speed (Principle III).
- **Alternatives considered**: Busy-looping the main thread in real time: depends on CI speed and
  on SwiftShader's own frame cost, so flaky.

## R4. Back/forward cache

- **Decision**: No extra listener. Browsers fire `visibilitychange` (visible) when a page is
  restored from the back/forward cache, so the same `resume()` call covers it.
- **Alternatives considered**: Listening to `pageshow` as well: would call `resume()` twice for
  one return, with no benefit.
