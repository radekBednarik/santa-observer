import { describe, expect, it } from 'vitest';
import {
  createLandmarkTour,
  type LandmarkInView,
  type TourInput,
  type TourOpen,
} from './landmarkTour.ts';

const NOTHING: TourOpen = { landmark: null, origin: 'visitor', other: false };
const at = (
  id: string,
  distanceKm: number,
  fit: LandmarkInView['fit'] = 'good',
): LandmarkInView => ({ id, distanceKm, fit });

/** Runs the tour against a fake store that applies its decisions, one step per 500 ms. */
function setup() {
  const tour = createLandmarkTour();
  let nowMs = 1000;
  let open: TourOpen = NOTHING;
  const run = (input: Partial<Pick<TourInput, 'active' | 'hold' | 'inView'>>, ms = 500) => {
    for (let t = 0; t < ms; t += 500) {
      const show = tour.step({
        nowMs,
        active: true,
        hold: 'none',
        inView: [],
        ...input,
        open,
      });
      if (show !== undefined) {
        open = show === null ? NOTHING : { landmark: show, origin: 'auto', other: false };
      }
      nowMs += 500;
    }
    return open.landmark;
  };
  return {
    tour,
    run,
    /** The visitor opens or closes something. */
    visitor: (next: TourOpen) => {
      if (next === NOTHING && open !== NOTHING) tour.closedByVisitor(open.landmark);
      open = next;
    },
  };
}

describe('landmark tour (specs/022)', () => {
  it('shows nothing without a visible landmark (FR-005)', () => {
    const { run } = setup();
    expect(run({})).toBeNull();
    expect(run({ inView: [at('a', 1, 'covered'), at('b', 2, 'edge')] })).toBeNull();
  });

  it('keeps a single landmark open for as long as it is visible', () => {
    const { run } = setup();
    expect(run({ inView: [at('a', 10)] })).toBe('a');
    expect(run({ inView: [at('a', 10)] }, 60_000)).toBe('a');
  });

  it('goes round every 10 s, the nearest unseen first, then the one shown longest ago', () => {
    const { run } = setup();
    const inView = [at('far', 300), at('near', 10), at('mid', 100)];
    expect(run({ inView })).toBe('near');
    expect(run({ inView }, 9_500)).toBe('near');
    expect(run({ inView })).toBe('mid');
    expect(run({ inView }, 10_000)).toBe('far');
    expect(run({ inView }, 10_000)).toBe('near');
    // A new one comes before those already shown, and waits for its turn.
    const more = [...inView, at('new', 900)];
    expect(run({ inView: more }, 5_000)).toBe('near');
    expect(run({ inView: more }, 5_000)).toBe('new');
  });

  it('moves on at once when the landmark is no longer visible, or closes (FR-004)', () => {
    const { run } = setup();
    expect(run({ inView: [at('a', 1), at('b', 2)] })).toBe('a');
    expect(run({ inView: [at('a', 1, 'edge'), at('b', 2)] })).toBe('a');
    expect(run({ inView: [at('a', 1, 'covered'), at('b', 2)] })).toBe('b');
    expect(run({ inView: [] })).toBeNull();
  });

  it("leaves the visitor's own tiles alone and continues 3 s after they close (FR-010)", () => {
    const { run, visitor } = setup();
    const inView = [at('a', 1), at('b', 2)];
    run({ inView });
    visitor({ landmark: null, origin: 'visitor', other: true });
    run({ inView }, 30_000);
    visitor(NOTHING);
    expect(run({ inView }, 3_000)).toBeNull();
    expect(run({ inView })).toBe('b');
  });

  it('does not count a landmark replaced by a visitor tile as closed', () => {
    const { run, visitor } = setup();
    const inView = [at('a', 1)];
    run({ inView });
    visitor({ landmark: null, origin: 'visitor', other: true });
    run({ inView });
    visitor(NOTHING);
    expect(run({ inView }, 3_500)).toBe('a');
  });

  it.each(['auto', 'kept', 'visitor'] as const)(
    'skips a closed landmark (%s) until it left the view and came back (FR-011)',
    (origin) => {
      const { run, visitor } = setup();
      run({ inView: [at('a', 1)] });
      visitor({ landmark: 'a', origin, other: false });
      run({ inView: [at('a', 1)] });
      visitor(NOTHING);
      expect(run({ inView: [at('a', 1)] }, 60_000)).toBeNull();
      // Under a panel is still in view.
      run({ inView: [at('a', 1, 'covered')] });
      expect(run({ inView: [at('a', 1)] })).toBeNull();
      expect(run({ inView: [at('a', 1), at('b', 2)] })).toBe('b');
      run({ inView: [] });
      expect(run({ inView: [at('a', 1)] })).toBe('a');
    },
  );

  it('stands still while the tile is read, but not when its landmark leaves (FR-014)', () => {
    const { run } = setup();
    const inView = [at('a', 1), at('b', 2)];
    run({ inView }, 5_000);
    expect(run({ inView, hold: 'reading' }, 60_000)).toBe('a');
    expect(run({ inView }, 5_000)).toBe('a');
    expect(run({ inView })).toBe('b');
    expect(run({ inView: [at('a', 1)], hold: 'reading' })).toBe('a');
  });

  it('changes nothing while blocked, and goes on with the rest of its time', () => {
    const { run } = setup();
    const inView = [at('a', 1), at('b', 2)];
    expect(run({ inView, hold: 'blocked' })).toBeNull();
    run({ inView }, 5_000);
    expect(run({ inView: [], hold: 'blocked' }, 60_000)).toBe('a');
    expect(run({ inView }, 5_000)).toBe('a');
    expect(run({ inView })).toBe('b');
  });

  it('closes its tile when not active, also while blocked (FR-009)', () => {
    const { run } = setup();
    const inView = [at('a', 1)];
    run({ inView });
    expect(run({ inView, active: false, hold: 'blocked' })).toBeNull();
    expect(run({ inView })).toBe('a');
  });

  it('remembers closed landmarks while not active, until they leave the view (FR-011)', () => {
    const { run, visitor } = setup();
    const inView = [at('a', 1)];
    run({ inView });
    visitor(NOTHING);
    run({ active: false }, 10_000);
    expect(run({ inView }, 10_000)).toBeNull();
    run({ active: false });
    run({ inView: [] });
    expect(run({ inView })).toBe('a');
  });

  it('does not carry a pause over from before it was active (FR-001)', () => {
    const { run, visitor } = setup();
    visitor({ landmark: null, origin: 'visitor', other: true });
    run({ active: false });
    visitor(NOTHING);
    run({ active: false }, 10_000);
    expect(run({ inView: [at('a', 1)] })).toBe('a');
  });

  it('starts afresh when the feature was switched off and on (FR-011)', () => {
    const { run, visitor, tour } = setup();
    const inView = [at('a', 1)];
    run({ inView });
    visitor(NOTHING);
    tour.reset();
    expect(run({ inView })).toBe('a');
  });

  it('notices a close followed at once by another tile (FR-011)', () => {
    const { run, visitor } = setup();
    const inView = [at('a', 1)];
    run({ inView });
    visitor(NOTHING);
    visitor({ landmark: null, origin: 'visitor', other: true });
    run({ inView });
    visitor(NOTHING);
    expect(run({ inView }, 10_000)).toBeNull();
  });

  it("does not close the visitor's tile when not active", () => {
    const { run, visitor } = setup();
    run({ inView: [at('a', 1)] });
    visitor({ landmark: 'a', origin: 'kept', other: false });
    expect(run({ active: false })).toBe('a');
  });
});
