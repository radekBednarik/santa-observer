import { describe, expect, it } from 'vitest';
import { nextPresentation, santaIconVisible, type Presentation } from './presentation.ts';

describe('model presentation state (data-model.md "ModelPresentation")', () => {
  it('starts loading when the 3D view is first shown', () => {
    expect(nextPresentation('idle', 'show3d')).toBe('loading');
  });

  it('does not reload once loading, ready or failed', () => {
    for (const state of ['loading', 'ready', 'failed'] as const) {
      expect(nextPresentation(state, 'show3d')).toBe(state);
    }
  });

  it('becomes ready when loaded, failed on an error', () => {
    expect(nextPresentation('loading', 'loaded')).toBe('ready');
    expect(nextPresentation('loading', 'failed')).toBe('failed');
  });

  it('can fail after being ready (e.g. lost drawing context), and failed is terminal', () => {
    expect(nextPresentation('ready', 'failed')).toBe('failed');
    expect(nextPresentation('failed', 'loaded')).toBe('failed');
  });

  it('ignores a load result that arrives without a load in progress', () => {
    expect(nextPresentation('idle', 'loaded')).toBe('idle');
  });

  it('shows exactly one Santa: the icon is hidden only when the model is ready in 3D (FR-006)', () => {
    const states: Presentation[] = ['idle', 'loading', 'ready', 'failed'];
    for (const state of states) {
      expect(santaIconVisible(state, '2d')).toBe(true);
      expect(santaIconVisible(state, '3d')).toBe(state !== 'ready');
    }
  });
});
