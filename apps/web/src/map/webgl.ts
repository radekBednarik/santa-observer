/** MapLibre GL JS 6 requires WebGL2 (research.md R1); without it no map can be rendered. */
export function detectWebGL2(
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): boolean {
  try {
    const gl = createCanvas().getContext('webgl2');
    if (!gl) return false;
    // Release the probe context right away; browsers cap the number of live contexts.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
