// When the sleigh bells may ring (specs/007 FR-008, FR-013, FR-014; specs/008 FR-005).
import type { JourneyPhase } from '@santa/core';

export interface PlayInput {
  /** The browser can play audio at all. */
  supported: boolean;
  /** The visitor has interacted with the page (autoplay policy). */
  unlocked: boolean;
  /** The sound preference. */
  enabled: boolean;
  /** The page is not hidden. */
  visible: boolean;
  /** Santa's phase, or null before the first journey state. */
  phase: JourneyPhase | null;
}

/** Bells ring only while Santa is out on his night, sound is on and the page can be heard. */
export function shouldPlay(input: PlayInput): boolean {
  return (
    input.supported &&
    input.unlocked &&
    input.enabled &&
    input.visible &&
    (input.phase === 'in-flight' || input.phase === 'at-stop')
  );
}
