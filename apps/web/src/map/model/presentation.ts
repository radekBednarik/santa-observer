// Which Santa the 3D view shows (research R7, data-model.md "ModelPresentation"): the flat sleigh
// picture until the 3D model is ready, and again for good once the model has failed.
import type { View } from '@santa/core';

export type Presentation = 'idle' | 'loading' | 'ready' | 'failed';
export type PresentationEvent = 'show3d' | 'loaded' | 'failed';

export function nextPresentation(state: Presentation, event: PresentationEvent): Presentation {
  if (state === 'failed') return 'failed';
  switch (event) {
    case 'show3d':
      return state === 'idle' ? 'loading' : state;
    case 'loaded':
      return state === 'loading' ? 'ready' : state;
    case 'failed':
      return state === 'idle' ? state : 'failed';
  }
}

/** Exactly one Santa is visible (FR-006): the flat picture hides only behind a ready 3D model. */
export function santaIconVisible(state: Presentation, view: View): boolean {
  return !(view === '3d' && state === 'ready');
}
