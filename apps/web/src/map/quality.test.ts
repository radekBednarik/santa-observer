import { describe, expect, it, vi } from 'vitest';
import { createQualityMonitor } from './quality.ts';

/** Feed frames at `fps` for `seconds`, starting at `from` ms; returns the end time. */
function run(monitor: { frame(now: number): void }, from: number, fps: number, seconds: number) {
  const step = 1000 / fps;
  let t = from;
  for (; t < from + seconds * 1000; t += step) monitor.frame(t);
  return t;
}

describe('createQualityMonitor (T074)', () => {
  it('stays high at a steady 60 fps', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    run(monitor, 0, 60, 20);
    expect(monitor.quality).toBe('high');
  });

  it('drops to low after a sustained low frame rate, and stays low', () => {
    const onChange = vi.fn();
    const monitor = createQualityMonitor({ reducedMotion: false });
    monitor.subscribe(onChange);
    const t = run(monitor, 0, 15, 11); // the first 5 s window is warm-up
    expect(monitor.quality).toBe('low');
    expect(onChange).toHaveBeenCalledWith('low');
    run(monitor, t, 60, 20); // recovered frame rate: no flapping back
    expect(monitor.quality).toBe('low');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('ignores a short stutter', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    let t = run(monitor, 0, 60, 3);
    t = run(monitor, t, 10, 1);
    run(monitor, t, 60, 10);
    expect(monitor.quality).toBe('high');
  });

  it('ignores a slow first window while the map is still loading', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    const t = run(monitor, 0, 10, 5.5);
    run(monitor, t, 60, 20);
    expect(monitor.quality).toBe('high');
  });

  it('counts frames more than a second apart as slow, not as a pause', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    for (let t = 0; t <= 60_000; t += 1100) monitor.frame(t);
    expect(monitor.quality).toBe('low');
  });

  it('counts repeated stalls as slow time', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    let t = 0;
    for (let i = 0; i < 30; i++) {
      t = run(monitor, t, 10, 1.8);
      t += 1200; // stall
    }
    expect(monitor.quality).toBe('low');
  });

  it('stays high after a single stall at a healthy 30 fps', () => {
    for (const stallMs of [1500, 3000, 4900]) {
      const monitor = createQualityMonitor({ reducedMotion: false });
      const t = run(monitor, 0, 30, 12);
      run(monitor, t + stallMs, 30, 10);
      expect(monitor.quality, `stall ${String(stallMs)} ms`).toBe('high');
    }
  });

  it('stays high after a window-long stall right after a window boundary', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    // Warm-up (0-5 s) and one judged window (5-10 s) at 10 ms frames; a window restarts at 10 s.
    for (let t = 0; t <= 10_000; t += 10) monitor.frame(t);
    monitor.frame(10_010); // one short interval in the new window
    monitor.frame(15_000); // then a 4.99 s stall closes it with two intervals [10, 4990]
    expect(monitor.quality).toBe('high');
  });

  it('does not count time while paused (page hidden)', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    let t = run(monitor, 0, 30, 12);
    for (let i = 0; i < 10; i++) {
      monitor.pause();
      t = run(monitor, t + 3000, 30, 2); // back after 3 s hidden
    }
    expect(monitor.quality).toBe('high');
  });

  it('does not count a hidden tab (no frames) as slow', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    const t = run(monitor, 0, 60, 2);
    run(monitor, t + 30_000, 60, 10);
    expect(monitor.quality).toBe('high');
  });

  it('is low while reduced motion is preferred, and follows changes to the preference', () => {
    const monitor = createQualityMonitor({ reducedMotion: true });
    expect(monitor.quality).toBe('low');
    monitor.setReducedMotion(false);
    expect(monitor.quality).toBe('high');
    monitor.setReducedMotion(true);
    expect(monitor.quality).toBe('low');
  });
});
