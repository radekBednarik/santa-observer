import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createPreviewClock } from '@santa/core';
import { initialAppState, useAppStore } from '../app/store.ts';
import { PreviewControls, WatchPreviewButton } from './PreviewControls.tsx';

afterEach(() => {
  cleanup();
  useAppStore.setState(initialAppState);
});

function withPreview() {
  let real = 0;
  const clock = createPreviewClock({ startUtc: 1_000_000, endUtc: 9_000_000, realNow: () => real });
  useAppStore.setState({ mode: 'preview', previewClock: clock, snapshotNowUtc: 1_000_000 });
  render(<PreviewControls />);
  return {
    clock,
    advance: (ms: number) => {
      real += ms;
    },
  };
}

describe('PreviewControls', () => {
  it('is labelled as a preview and changes the clock speed', () => {
    const env = withPreview();
    expect(screen.getByTestId('preview-banner').textContent).toMatch(/preview/i);
    fireEvent.click(screen.getByTestId('preview-speed-600'));
    expect(env.clock.speed).toBe(600);
    expect(screen.getByTestId('preview-speed-600').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('preview-speed-60').getAttribute('aria-pressed')).toBe('false');
  });

  it('pauses, resumes and restarts the clock', () => {
    const env = withPreview();
    env.advance(1000);
    fireEvent.click(screen.getByTestId('preview-pause'));
    expect(env.clock.status).toBe('paused');
    expect(screen.getByTestId('preview-pause').textContent).toBe('Resume');
    fireEvent.click(screen.getByTestId('preview-pause'));
    expect(env.clock.status).toBe('playing');
    fireEvent.click(screen.getByTestId('preview-restart'));
    expect(env.clock.now()).toBe(1_000_000);
  });

  it('shows the new clock state when a new preview starts after an exit', () => {
    const first = withPreview();
    fireEvent.click(screen.getByTestId('preview-speed-600'));
    fireEvent.click(screen.getByTestId('preview-pause'));
    expect(first.clock.status).toBe('paused');
    fireEvent.click(screen.getByTestId('preview-exit'));
    const second = createPreviewClock({ startUtc: 1_000_000, endUtc: 9_000_000, realNow: () => 0 });
    act(() => {
      useAppStore.setState({ mode: 'preview', previewClock: second });
    });
    expect(screen.getByTestId('preview-speed-60').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('preview-speed-600').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('preview-pause').textContent).toBe('Pause');
  });

  it('exits back to live mode', () => {
    withPreview();
    fireEvent.click(screen.getByTestId('preview-exit'));
    expect(useAppStore.getState()).toMatchObject({ mode: 'live', previewClock: null });
  });

  it('renders nothing in live mode, where Watch preview is offered instead', () => {
    const { container } = render(<PreviewControls />);
    expect(container.textContent).toBe('');
    render(<WatchPreviewButton />);
    expect(screen.getByRole('button', { name: 'Watch preview' })).toBeTruthy();
  });
});
