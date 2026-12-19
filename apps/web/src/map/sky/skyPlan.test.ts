import { describe, expect, it } from 'vitest';
import { skyPlan } from './skyPlan.ts';

describe('skyPlan', () => {
  it('draws everything in high quality', () => {
    expect(skyPlan('high')).toEqual({ stars: true, milkyWay: true, twinkle: true });
  });

  it('keeps the stars but drops the extras in low quality (and so for reduced motion)', () => {
    expect(skyPlan('low')).toEqual({ stars: true, milkyWay: false, twinkle: false });
  });
});
