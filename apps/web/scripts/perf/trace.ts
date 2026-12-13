// Trace summary for the processor-load measurement (specs/019 research R2): the processor time of
// the page's main thread and of its Web Workers (the map's background threads), from the top-level
// tasks of a Chromium trace. Thread time (`tdur`) is used when present, so time a thread spent
// waiting is not counted; otherwise the wall time (`dur`). Times in a trace are microseconds.

export interface TraceEvent {
  ph: string;
  name: string;
  pid: number;
  tid: number;
  /** Start, in microseconds; metadata events may lack it. */
  ts?: number;
  dur?: number;
  tdur?: number;
  args?: { name?: string };
}

const MAIN = 'CrRendererMain';
const WORKER = /^DedicatedWorker/;

/**
 * Processor time of the main thread and the workers, and the traced span (first to last event,
 * metadata aside) to divide it by. A task reported twice (same thread and start time, e.g. under
 * two trace categories) counts once.
 */
export function summariseTrace(events: readonly TraceEvent[]): {
  mainMs: number;
  workerMs: number;
  spanMs: number;
} {
  const names = new Map<string, string>();
  for (const event of events) {
    if (event.ph === 'M' && event.name === 'thread_name' && event.args?.name) {
      names.set(`${String(event.pid)}:${String(event.tid)}`, event.args.name);
    }
  }
  let mainUs = 0;
  let workerUs = 0;
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  const seen = new Set<string>();
  for (const event of events) {
    if (event.ph !== 'M' && event.ts !== undefined) {
      first = Math.min(first, event.ts);
      last = Math.max(last, event.ts + (event.dur ?? 0));
    }
    if (event.ph !== 'X' || event.name !== 'RunTask') continue;
    const thread = `${String(event.pid)}:${String(event.tid)}`;
    const name = names.get(thread);
    if (name === undefined) continue;
    const key = `${thread}:${String(event.ts)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const us = event.tdur ?? event.dur ?? 0;
    if (name === MAIN) mainUs += us;
    else if (WORKER.test(name)) workerUs += us;
  }
  const spanMs = last > first ? (last - first) / 1000 : 0;
  return { mainMs: mainUs / 1000, workerMs: workerUs / 1000, spanMs };
}

/** The median of a non-empty list (the mean of the middle two for an even count). */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of an empty list');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? 0) + upper) / 2;
}
