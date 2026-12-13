import { describe, expect, it } from 'vitest';
import { median, summariseTrace, type TraceEvent } from './trace.ts';

const thread = (pid: number, tid: number, name: string): TraceEvent => ({
  ph: 'M',
  name: 'thread_name',
  pid,
  tid,
  args: { name },
});
let clock = 0;
const task = (pid: number, tid: number, dur: number, tdur?: number): TraceEvent => ({
  ph: 'X',
  name: 'RunTask',
  pid,
  tid,
  ts: (clock += 10_000),
  dur,
  ...(tdur === undefined ? {} : { tdur }),
});

describe('summariseTrace', () => {
  it('sums the thread time of top-level tasks on the main thread and the workers', () => {
    const events = [
      thread(1, 10, 'CrRendererMain'),
      thread(1, 11, 'DedicatedWorker thread'),
      thread(1, 12, 'DedicatedWorker thread'),
      task(1, 10, 5000, 4000),
      task(1, 10, 3000, 1000),
      task(1, 11, 2000, 1500),
      task(1, 12, 900, 500),
    ];
    expect(summariseTrace(events)).toMatchObject({ mainMs: 5, workerMs: 2 });
  });

  it('counts a task reported twice (same thread and start time) once', () => {
    const one = task(1, 10, 3000, 2000);
    expect(summariseTrace([thread(1, 10, 'CrRendererMain'), one, { ...one }]).mainMs).toBe(2);
  });

  it('measures the traced span from the first to the last event timestamp', () => {
    const events: TraceEvent[] = [
      { ph: 'M', name: 'thread_name', pid: 1, tid: 10, args: { name: 'CrRendererMain' } },
      { ph: 'X', name: 'RunTask', pid: 1, tid: 10, ts: 1_000_000, dur: 500 },
      { ph: 'i', name: 'Other', pid: 1, tid: 11, ts: 3_500_000 },
      { ph: 'X', name: 'Other', pid: 1, tid: 11, ts: 4_000_000, dur: 1_000_000 },
    ];
    expect(summariseTrace(events).spanMs).toBe(4000);
  });

  it('falls back to the wall time when a task has no thread time', () => {
    expect(summariseTrace([thread(1, 10, 'CrRendererMain'), task(1, 10, 2500)])).toMatchObject({
      mainMs: 2.5,
      workerMs: 0,
    });
  });

  it('ignores other threads, unnamed threads and other events', () => {
    const events = [
      thread(1, 10, 'CrRendererMain'),
      thread(2, 20, 'CrGpuMain'),
      thread(1, 13, 'Compositor'),
      task(2, 20, 9000, 9000),
      task(1, 13, 9000, 9000),
      task(1, 99, 9000, 9000),
      { ph: 'X', name: 'FunctionCall', pid: 1, tid: 10, ts: 1, dur: 9000, tdur: 9000 },
      { ph: 'B', name: 'RunTask', pid: 1, tid: 10, ts: 2 },
    ];
    expect(summariseTrace(events)).toMatchObject({ mainMs: 0, workerMs: 0 });
  });
});

describe('median', () => {
  it('takes the middle value of an odd count', () => {
    expect(median([5, 1, 3])).toBe(3);
  });

  it('takes the mean of the middle two of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('refuses an empty list', () => {
    expect(() => median([])).toThrow();
  });
});
