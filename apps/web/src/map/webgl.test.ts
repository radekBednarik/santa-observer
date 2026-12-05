import { describe, expect, it } from 'vitest';
import { detectWebGL2 } from './webgl.ts';

const canvasWith = (getContext: () => unknown) => () =>
  ({ getContext }) as unknown as HTMLCanvasElement;

describe('detectWebGL2', () => {
  it('is true when a webgl2 context can be created, and releases the probe context', () => {
    let lost = false;
    const gl = {
      getExtension: (name: string) =>
        name === 'WEBGL_lose_context'
          ? {
              loseContext: () => {
                lost = true;
              },
            }
          : null,
    };
    expect(detectWebGL2(canvasWith(() => gl))).toBe(true);
    expect(lost).toBe(true);
  });

  it('is false when the context is unavailable or creating it throws', () => {
    expect(detectWebGL2(canvasWith(() => null))).toBe(false);
    expect(
      detectWebGL2(
        canvasWith(() => {
          throw new Error('blocked');
        }),
      ),
    ).toBe(false);
  });
});
