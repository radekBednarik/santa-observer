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

describe('createQualityMonitor: returning to the page (specs/009)', () => {
  /** A monitor past its load-time warm-up and one judged window, at a healthy 60 fps. */
  const healthy = () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    const t = run(monitor, 0, 60, 12);
    expect(monitor.quality).toBe('high');
    return { monitor, t };
  };
  /** A monitor that dropped to low from slow frames. */
  const slowed = () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    const t = run(monitor, 0, 15, 11);
    expect(monitor.quality).toBe('low');
    return { monitor, t };
  };

  // US1, FR-001: the busy catch-up after a return is a warm-up, like after page load.
  it('does not judge the first window after a return', () => {
    const { monitor, t } = healthy();
    monitor.pause();
    monitor.resume();
    run(monitor, t + 3000, 10, 6);
    expect(monitor.quality).toBe('high');
  });

  // FR-003, SC-003: after the warm-up, a really slow device is judged as after a page load.
  it('drops to low again when frames stay slow past the warm-up and one window', () => {
    const { monitor, t } = healthy();
    monitor.pause();
    monitor.resume();
    run(monitor, t + 3000, 10, 11);
    expect(monitor.quality).toBe('low');
  });

  it('restarts the warm-up when the page returns before it finished', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    const t = run(monitor, 0, 60, 2);
    monitor.pause();
    monitor.resume();
    run(monitor, t + 1000, 10, 6);
    expect(monitor.quality).toBe('high');
  });

  // US1 scenario 3: every busy return is a warm-up, however many there are.
  it('stays high across repeated busy returns', () => {
    const { monitor, t: start } = healthy();
    let t = start;
    for (let i = 0; i < 3; i++) {
      monitor.pause();
      monitor.resume();
      t = run(monitor, t + 2000, 10, 6);
      expect(monitor.quality, `return ${String(i + 1)}`).toBe('high');
    }
  });

  it('restarts the warm-up when the page is hidden again during it', () => {
    const { monitor, t } = healthy();
    monitor.pause();
    monitor.resume();
    const u = run(monitor, t + 2000, 10, 3);
    monitor.pause();
    monitor.resume();
    run(monitor, u + 2000, 10, 6);
    expect(monitor.quality).toBe('high');
  });

  // US2, FR-002, SC-002: a return withdraws an earlier slow verdict at once.
  it('withdraws a slow verdict on return and tells subscribers', () => {
    const { monitor } = slowed();
    const onChange = vi.fn();
    monitor.subscribe(onChange);
    monitor.pause();
    monitor.resume();
    expect(monitor.quality).toBe('high');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('high');
  });

  // FR-004: the reduced-motion preference is not a verdict and survives a return.
  it('keeps low quality for reduced motion across a return', () => {
    const monitor = createQualityMonitor({ reducedMotion: true });
    run(monitor, 0, 15, 11);
    const onChange = vi.fn();
    monitor.subscribe(onChange);
    monitor.pause();
    monitor.resume();
    expect(monitor.quality).toBe('low');
    expect(onChange).not.toHaveBeenCalled();
  });

  // FR-005: hiding alone changes nothing; only a return does.
  it('keeps the slow verdict while the page is hidden', () => {
    const { monitor } = slowed();
    monitor.pause();
    expect(monitor.quality).toBe('low');
  });

  it('does not notify subscribers when a return changes nothing', () => {
    const { monitor } = healthy();
    const onChange = vi.fn();
    monitor.subscribe(onChange);
    monitor.pause();
    monitor.resume();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('createQualityMonitor under the frame cap (specs/019)', () => {
  it('stays high at a 60 fps cap on a 144 Hz display (frames 13.9 and 20.8 ms apart)', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    let t = 0;
    for (let i = 0; i < 1200; i++) {
      t += i % 5 < 3 ? 1000 / 72 : 1000 / 48;
      monitor.frame(t);
    }
    expect(monitor.quality).toBe('high');
  });

  it('stays high at a steady 30 fps cap', () => {
    const monitor = createQualityMonitor({ reducedMotion: false });
    run(monitor, 0, 30, 20);
    expect(monitor.quality).toBe('high');
  });

  it('never judges frames slow with minFps 0 (the e2e suite)', () => {
    const monitor = createQualityMonitor({ reducedMotion: false, minFps: 0 });
    for (let t = 0; t < 60_000; t += 500) monitor.frame(t);
    expect(monitor.quality).toBe('high');
    monitor.setReducedMotion(true);
    expect(monitor.quality).toBe('low');
  });
});
