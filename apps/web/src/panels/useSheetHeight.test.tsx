import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePublishedHeight } from './useSheetHeight.ts';

/** jsdom has no ResizeObserver or layout: report a fixed height per element on observe. */
class FakeResizeObserver {
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe() {
    this.callback();
  }
  disconnect() {}
}

function Panel({ height }: { height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  usePublishedHeight(ref, true, '--test-height');
  return (
    <div
      ref={(element) => {
        ref.current = element;
        if (element) element.getBoundingClientRect = () => ({ height }) as DOMRect;
      }}
    />
  );
}

const value = () => document.documentElement.style.getPropertyValue('--test-height');

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('usePublishedHeight', () => {
  it('publishes the height and removes it on unmount', () => {
    const view = render(<Panel height={120} />);
    expect(value()).toBe('120px');
    view.unmount();
    expect(value()).toBe('');
  });

  it('keeps the newer panel’s height when an older one unmounts later', () => {
    const older = render(<Panel height={120} />);
    const newer = render(<Panel height={200} />);
    older.unmount();
    expect(value()).toBe('200px');
    newer.unmount();
    expect(value()).toBe('');
  });
});
