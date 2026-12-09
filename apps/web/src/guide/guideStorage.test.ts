import { afterEach, describe, expect, it } from 'vitest';
import { GUIDE_KEY, GUIDE_VERSION, markGuideSeen, shouldAutoOpenGuide } from './guideStorage.ts';

afterEach(() => {
  localStorage.clear();
});

/** A Storage whose every call throws, like blocked site data. */
const brokenStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
} as unknown as Storage;

describe('guide storage (specs/013 research R4)', () => {
  it('uses its own key, separate from the view preferences', () => {
    expect(GUIDE_KEY).toBe('santa-observer:guide:v');
    expect(GUIDE_VERSION).toBe(1);
  });

  it('opens automatically when nothing is remembered', () => {
    expect(shouldAutoOpenGuide()).toBe(true);
  });

  it.each(['', 'yes', '1.5', '0', '-1', 'NaN', '{"v":1}'])(
    'treats the unreadable value %j as not seen',
    (raw) => {
      localStorage.setItem(GUIDE_KEY, raw);
      expect(shouldAutoOpenGuide()).toBe(true);
    },
  );

  it('opens again for an older version and stays closed for the current or a newer one', () => {
    localStorage.setItem(GUIDE_KEY, String(GUIDE_VERSION - 1));
    expect(shouldAutoOpenGuide()).toBe(true);
    localStorage.setItem(GUIDE_KEY, String(GUIDE_VERSION));
    expect(shouldAutoOpenGuide()).toBe(false);
    localStorage.setItem(GUIDE_KEY, String(GUIDE_VERSION + 1));
    expect(shouldAutoOpenGuide()).toBe(false);
  });

  it('remembers the current version', () => {
    markGuideSeen();
    expect(localStorage.getItem(GUIDE_KEY)).toBe(String(GUIDE_VERSION));
    expect(shouldAutoOpenGuide()).toBe(false);
  });

  it('behaves as not seen and never throws when storage is blocked (FR-006)', () => {
    expect(shouldAutoOpenGuide(brokenStorage)).toBe(true);
    expect(() => {
      markGuideSeen(brokenStorage);
    }).not.toThrow();
  });
});
