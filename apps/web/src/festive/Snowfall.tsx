// Gentle snow over the whole page (specs/011 FR-025, FR-027, research R6): one canvas that never
// takes input, mounted only while snow should fall (switch on, no reduced motion, high quality).
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useAppStore } from '../app/store.ts';
import { createFrameGate } from '../app/frameGate.ts';
import { createFlakes, flakeX, stepFlakes, type Flake } from './snow.ts';

const QUERY = '(prefers-reduced-motion: reduce)';
const SEED = 1225;
const SNOW_MAX_FPS = 60;

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

const reducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, reducedMotion, () => false);
}

function SnowCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = createFlakes(SEED, width, height);
    };
    resize();
    window.addEventListener('resize', resize);

    let frame = 0;
    let last: number | null = null;
    // At most 60 frames per second, also on faster displays (specs/019 FR-005).
    const gate = createFrameGate({ intervalMs: 1000 / SNOW_MAX_FPS });
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!gate.shouldRun(now)) return;
      stepFlakes(flakes, last === null ? 0 : now - last, width, height);
      last = now;
      context.clearRect(0, 0, width, height);
      context.fillStyle = '#ffffff';
      for (const flake of flakes) {
        context.globalAlpha = flake.alpha;
        context.beginPath();
        context.arc(flakeX(flake), flake.y, flake.r, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvas} className="snowfall-canvas" />;
}

export function Snowfall() {
  const snow = useAppStore((s) => s.snow);
  const quality = useAppStore((s) => s.renderQuality);
  const reduced = useReducedMotion();
  const active = snow && !reduced && quality === 'high';
  return (
    <div
      className="snowfall"
      aria-hidden="true"
      data-testid="snowfall"
      data-snow={active ? 'on' : 'off'}
    >
      {active && <SnowCanvas />}
    </div>
  );
}
