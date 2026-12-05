#!/usr/bin/env node
// Load test for SC-006: "at least 200 visitors watching at the same time without slowing down".
//
// It models what visitors actually ask this server for (map tiles come from the tile provider):
//   1. Arrival: 200 visitors open the app at once. Each fetches every file of a first visit (the
//      page, its scripts, styles and icons, config.json, the content-hashed route data and
//      api/time, all under the app's prefix), discovered from the running service, so it works
//      against any deployment.
//      Budget: p99 <= 1.5 s for a visitor to receive all of its first-visit files, half of
//      SC-001's 3 s to see Santa (the rest is for parsing, map start-up and tiles). Each visitor
//      fetches its files one after another: the timing is pessimistic next to a browser fetching
//      in parallel, while the burst (at most one request in flight per visitor) is gentler than
//      real browsers with several connections each. Each file's p99 is reported too.
//   2. Watching: 200 open connections keep asking for api/time at 1 request per second each,
//      about 600x what the app really does (once per 10 min, on focus and on wake). The clients
//      start their timers together, so this arrives as a burst of 200 each second: harsher than
//      real visitors.
//      Budget: p99 <= 250 ms, so the trusted clock (server time + rtt/2) stays within 125 ms.
// Both phases fail on any connection error, timeout or non-2xx response. --stress adds a
// closed-loop saturation run that reports capacity only (no pass/fail).
//
// Run it from another machine on the same network, not on the Raspberry Pi itself (the load
// generator would compete with the server for CPU), and watch `docker stats` on the Pi:
//   pnpm loadtest -- --url http://pi.local:8080/santa/
// Needs Node 26 and `pnpm install` in this repository. --url is the app's URL, its prefix included
// (specs/002-subpath-deployment), e.g. http://pi.local:8080/santa/.
// Exit codes: 0 pass, 1 a budget or error check failed, 2 bad arguments or target unreachable.
import { parseArgs } from 'node:util';
import autocannon from 'autocannon';

const USAGE = `Usage: pnpm loadtest -- [--url http://host:8080/santa/] [--visitors 200] [--duration 60]
                     [--arrival-p99 1500] [--watch-p99 250] [--stress]
  --url          URL of the app, prefix included (default: $LOADTEST_URL or
                 http://localhost:8080/santa/)
  --visitors     simultaneous visitors (default 200, SC-006)
  --duration     length of the watching phase in seconds (default 60)
  --arrival-p99  budget in ms for one visitor's whole first visit (default 1500)
  --watch-p99    budget in ms for api/time while watching (default 250)
  --stress       also run a saturation test and report capacity (no pass/fail)`;

function fail(message, code, { usage = false } = {}) {
  console.error(`${message}\n`);
  if (usage) console.error(USAGE);
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    // `pnpm loadtest -- --url ...` passes the `--` separator through.
    args: process.argv.slice(2).filter((arg) => arg !== '--'),
    options: {
      url: {
        type: 'string',
        default: process.env.LOADTEST_URL ?? 'http://localhost:8080/santa/',
      },
      visitors: { type: 'string', default: '200' },
      duration: { type: 'string', default: '60' },
      'arrival-p99': { type: 'string', default: '1500' },
      'watch-p99': { type: 'string', default: '250' },
      stress: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  }));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error), 2, { usage: true });
}
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

/** A positive whole number, or exit 2. */
function positiveInt(name) {
  const value = Number(values[name]);
  if (!Number.isInteger(value) || value <= 0) {
    fail(`--${name} must be a positive whole number, got "${values[name]}"`, 2, { usage: true });
  }
  return value;
}

let origin;
/** The app's path prefix with a trailing slash, e.g. /santa/. */
let base;
try {
  const url = new URL(values.url);
  if (!/^https?:$/.test(url.protocol) || url.search !== '' || url.hash !== '') {
    throw new Error('not a plain http(s) URL');
  }
  // The app lives under its prefix: a bare origin would load-test redirects and 404s.
  if (url.pathname === '/') throw new Error('no prefix');
  origin = url.origin;
  base = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
} catch {
  fail(`--url must be the app's URL such as http://pi.local:8080/santa/, got "${values.url}"`, 2, {
    usage: true,
  });
}
const visitors = positiveInt('visitors');
const duration = positiveInt('duration');
const arrivalBudget = positiveInt('arrival-p99');
const watchBudget = positiveInt('watch-p99');

async function get(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`GET ${path}: HTTP ${String(response.status)}`);
  return response.text();
}

/** Every file a first visit loads from this server, read from the running service. */
async function discoverFirstVisit() {
  const html = await get(base);
  const local = (ref) => {
    const url = new URL(ref, `${origin}/`);
    return url.origin === origin ? url.pathname : undefined;
  };
  const refs = [
    ...[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1]),
  ]
    .map(local)
    .filter((path) => path !== undefined);
  let routePath;
  for (const path of refs.filter((p) => p.endsWith('.js'))) {
    // The full path, prefix included (e.g. /santa/data/route.<hash>.json).
    routePath ??= /(?:\/[\w-]+)*\/data\/route\.[\w-]+\.json/.exec(await get(path))?.[0];
  }
  if (!routePath) throw new Error('route data URL not found in the page scripts');
  return [...new Set([base, ...refs, `${base}config.json`, routePath, `${base}api/time`])];
}

let firstVisit;
try {
  firstVisit = await discoverFirstVisit();
} catch (error) {
  const cause =
    error instanceof Error
      ? (error.cause?.code ??
        error.cause?.errors?.[0]?.code ??
        error.cause?.message ??
        error.message)
      : String(error);
  fail(`Cannot read the app from ${origin}: ${cause}`, 2);
}

// Accept-Encoding as a browser sends it, so the test measures the compressed responses.
const headers = { 'accept-encoding': 'gzip, br, zstd' };
const toRequests = (paths) => paths.map((path) => ({ method: 'GET', path, headers }));
const failures = [];

/** p-th percentile (0-100) of a list of numbers, nearest rank. */
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
}

function summarise(name, result, budget) {
  const { p50, p99, max } = result.latency;
  console.log(
    `${name}: ${String(result.requests.total)} requests, p50 ${String(p50)} ms, ` +
      `p99 ${String(p99)} ms, max ${String(max)} ms, ${String(result.errors)} errors, ` +
      `${String(result.timeouts)} timeouts, ${String(result.non2xx)} non-2xx`,
  );
  if (budget === undefined) return;
  const problems = [];
  if (result.requests.total === 0 || result['2xx'] === 0) problems.push('no successful requests');
  if (result.errors > 0) problems.push(`${String(result.errors)} connection errors`);
  if (result.timeouts > 0) problems.push(`${String(result.timeouts)} timeouts`);
  if (result.non2xx > 0) problems.push(`${String(result.non2xx)} non-2xx responses`);
  if (p99 > budget) problems.push(`p99 ${String(p99)} ms over the ${String(budget)} ms budget`);
  for (const problem of problems) failures.push(`${name}: ${problem}`);
}

console.log(`Load test against ${origin}${base} with ${String(visitors)} visitors (SC-006)`);
console.log(`First visit: ${firstVisit.join(', ')}`);

// Unloaded reference, for comparison in the report.
const baseline = await autocannon({
  url: origin,
  connections: 1,
  amount: firstVisit.length * 5,
  requests: toRequests(firstVisit),
});
summarise('Baseline (1 visitor)', baseline);

// Phase 1: every visitor loads every first-visit file once, all at the same time. Responses are
// recorded per file and per visitor (connection), which fetches its files in page order.
const byPath = new Map();
const byVisitor = new Map();
const arrivalRun = autocannon({
  url: origin,
  connections: visitors,
  amount: visitors * firstVisit.length,
  requests: toRequests(firstVisit),
  timeout: 10,
});
arrivalRun.on('response', (client, _status, _bytes, responseTime) => {
  const path = client.requestIterator?.currentRequest?.path ?? '?';
  const times = byPath.get(path) ?? [];
  times.push(responseTime);
  byPath.set(path, times);
  const visit = byVisitor.get(client) ?? { total: 0, files: 0 };
  visit.total += responseTime;
  visit.files += 1;
  byVisitor.set(client, visit);
});
const arrival = await arrivalRun;
// Errors, timeouts and non-2xx fail here; the budget applies to whole visits (below).
summarise('Arrival (all requests)', arrival, Infinity);
for (const [path, times] of byPath) {
  console.log(
    `  ${path}: p50 ${String(Math.round(percentile(times, 50)))} ms, p99 ${String(Math.round(percentile(times, 99)))} ms`,
  );
}
const visitorTimes = [...byVisitor.values()].map((visit) => visit.total);
const visitorP99 = Math.round(percentile(visitorTimes, 99));
console.log(
  `  whole first visit per visitor: p50 ${String(Math.round(percentile(visitorTimes, 50)))} ms, p99 ${String(visitorP99)} ms`,
);
// A request dropped without an error (the server closing a keep-alive connection) leaves a
// visitor short of files, so every visitor must have received every file.
const complete = [...byVisitor.values()].filter((visit) => visit.files === firstVisit.length);
if (complete.length < visitors) {
  failures.push(
    `Arrival: only ${String(complete.length)} of ${String(visitors)} visitors received every file`,
  );
}
if (visitorP99 > arrivalBudget) {
  failures.push(
    `Arrival: a whole first visit took ${String(visitorP99)} ms (p99), over the ${String(arrivalBudget)} ms budget`,
  );
}

// Phase 2: visitors stay connected and keep the trusted clock in sync.
const watching = await autocannon({
  url: origin,
  connections: visitors,
  duration,
  overallRate: visitors,
  // The rate is fixed, so record real response times (autocannon's correction would add
  // synthetic samples with a wrong 1 ms interval at this rate).
  ignoreCoordinatedOmission: true,
  requests: toRequests([`${base}api/time`]),
  timeout: 10,
});
summarise('Watching', watching, watchBudget);

if (values.stress) {
  const stress = await autocannon({
    url: origin,
    connections: visitors,
    duration: Math.min(duration, 30),
    requests: toRequests(firstVisit),
  });
  summarise('Stress (capacity, no budget)', stress);
  console.log(`Capacity: about ${String(Math.round(stress.requests.average))} requests per second`);
}

if (failures.length > 0) {
  console.error(`FAIL (SC-006):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
const custom =
  visitors < 200 || duration < 60 || arrivalBudget > 1500 || watchBudget > 250
    ? ' (custom settings, not SC-006)'
    : '';
console.log(`PASS${custom || ' (SC-006)'}: every check within budget`);
