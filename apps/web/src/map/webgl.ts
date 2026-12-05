/** MapLibre GL JS 6 requires WebGL2 (research.md R1); without it no map can be rendered. */
export function detectWebGL2(
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): boolean {
  try {
    return createCanvas().getContext('webgl2') !== null;
  } catch {
    return false;
  }
}
