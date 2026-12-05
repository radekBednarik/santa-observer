#!/usr/bin/env node
// Load test for SC-006: at least 200 visitors watching at once without slowing down.
//
// Each of the 200 connections behaves like a visitor opening the app: the page, the
// content-hashed route data and the time endpoint, cycling for the whole run. The route URL is
// discovered from the running service itself (page -> script bundle -> /data/route.<hash>.json),
// so the test works against any deployment (for example the Raspberry Pi) without a local build.
//
// Usage: pnpm loadtest [-- --url http://pi.local:8080 --connections 200 --duration 60]
//        (LOADTEST_URL is used when --url is not given.)
import { parseArgs } from 'node:util';
import autocannon from 'autocannon';

const { values } = parseArgs({
  // `pnpm loadtest -- --url ...` passes the `--` separator through.
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    url: { type: 'string', default: process.env.LOADTEST_URL ?? 'http://localhost:8080' },
    connections: { type: 'string', default: '200' },
    duration: { type: 'string', default: '60' },
    // Pass criteria: no errors or non-2xx responses, and p99 latency under this many ms.
    'max-p99': { type: 'string', default: '1000' },
  },
});

const base = values.url.replace(/\/$/, '');
const connections = Number(values.connections);
const duration = Number(values.duration);
const maxP99 = Number(values['max-p99']);

async function text(path) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`GET ${path}: HTTP ${String(response.status)}`);
  return response.text();
}

/** Find the hashed route JSON URL by reading the page and its module scripts. */
async function discoverRouteUrl() {
  const html = await text('/');
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  for (const src of scripts) {
    const js = await text(new URL(src, `${base}/`).pathname);
    const match = /\/data\/route\.[\w-]+\.json/.exec(js);
    if (match) return match[0];
  }
  throw new Error('route data URL not found in the page scripts');
}

const routePath = await discoverRouteUrl();
// Accept-Encoding as a browser sends it, so the test measures the compressed responses.
const headers = { 'accept-encoding': 'gzip, br, zstd' };
const requests = ['/', routePath, '/api/time'].map((path) => ({ method: 'GET', path, headers }));

console.log(
  `Load test: ${String(connections)} connections for ${String(duration)} s against ${base}`,
);
console.log(`Requests per visitor: ${requests.map((r) => r.path).join(', ')}`);

const result = await autocannon({
  url: base,
  connections,
  duration,
  requests,
});

console.log(autocannon.printResult(result));

const failures = [];
if (result.errors > 0) failures.push(`${String(result.errors)} connection errors`);
if (result.timeouts > 0) failures.push(`${String(result.timeouts)} timeouts`);
if (result.non2xx > 0) failures.push(`${String(result.non2xx)} non-2xx responses`);
if (result.latency.p99 > maxP99) {
  failures.push(`p99 latency ${String(result.latency.p99)} ms exceeds ${String(maxP99)} ms`);
}

if (failures.length > 0) {
  console.error(`FAIL (SC-006): ${failures.join('; ')}`);
  process.exit(1);
}
console.log(
  `PASS (SC-006): ${String(result.requests.total)} requests, p99 ${String(result.latency.p99)} ms, no errors`,
);
