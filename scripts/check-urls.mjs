#!/usr/bin/env node
// URL parity check (AC1).
//
// Normal mode: every path in docs/refresh/expected-urls.txt must be
//   - post URLs (/blog/<slug>/): exactly 200, no redirect
//   - everything else: 200, or one 301 whose Location returns 200 directly
//     (R14: the /blog/_pages/...html QUnit paths must 301 to the extensionless URL)
//
// --expect-host-redirect <origin> mode: every path on --base must return exactly one
//   301 whose Location is <origin><same path>[?query], and that location must return 200.
//   Exception: the two legacy QUnit paths may take one more 301 to the extensionless 200
//   (karbassi.com's _redirects does that move), so they are allowed exactly one extra hop.
//
// Usage:
//   node scripts/check-urls.mjs [--base <origin>] [--expect-host-redirect <origin>] [--file <path>]
// Without --base, starts `npx wrangler dev --port 8787`, waits for /blog/, runs, then kills it.

import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_BASE = 'http://localhost:8787';
const CONCURRENCY = 8;
const TIMEOUT_MS = 15_000;
const POST_RE = /^\/blog\/[a-z0-9-]+\/$/;

function parseArgs(argv) {
  const opts = {
    base: null,
    expectHostRedirect: null,
    file: path.join(repoRoot, 'docs/refresh/expected-urls.txt'),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--base') opts.base = new URL(value()).origin;
    else if (arg === '--expect-host-redirect') opts.expectHostRedirect = new URL(value()).origin;
    else if (arg === '--file') opts.file = path.resolve(value());
    else throw new Error(`unknown argument ${arg}`);
  }
  return opts;
}

async function get(url) {
  const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  await res.body?.cancel().catch(() => {});
  return { status: res.status, location: res.headers.get('location') };
}

function resolveLocation(location, from) {
  return location ? new URL(location, from).href : null;
}

// /blog/_pages/posts/<d>/<name>.html -> /blog/posts/<d>/<name>
function legacyQunitTarget(p) {
  if (p.startsWith('/blog/_pages/') && p.endsWith('.html')) {
    return p.replace('/blog/_pages/', '/blog/').replace(/\.html$/, '');
  }
  return null;
}

function fail(p, first, reason) {
  return { path: p, status: first.status, location: first.location ?? '-', reason };
}

async function checkNormal(base, p) {
  const url = base + p;
  const first = await get(url);

  if (POST_RE.test(p)) {
    return first.status === 200 ? null : fail(p, first, 'post URL must be 200 with no redirect');
  }
  if (first.status === 200) return null;
  if (first.status !== 301) return fail(p, first, 'expected 200 or a single 301');

  const loc = resolveLocation(first.location, url);
  if (!loc) return fail(p, first, '301 without Location');

  const qunitTarget = legacyQunitTarget(p);
  if (qunitTarget) {
    const want = new URL(qunitTarget, base).href;
    if (loc !== want) return fail(p, first, `QUnit 301 must go to ${want}`);
  }

  const second = await get(loc);
  if (second.status !== 200) {
    return fail(p, first, `target ${loc} returned ${second.status}, need 200 in one hop`);
  }
  return null;
}

async function checkHostRedirect(base, expectOrigin, p) {
  const url = base + p;
  const first = await get(url);
  if (first.status !== 301) return fail(p, first, 'expected exactly one 301');

  const loc = resolveLocation(first.location, url);
  const want = new URL(p, expectOrigin).href;
  if (loc !== want) return fail(p, first, `Location must be ${want}`);

  const second = await get(loc);
  if (second.status === 200) return null;

  const qunitTarget = legacyQunitTarget(p);
  if (qunitTarget && second.status === 301) {
    const loc2 = resolveLocation(second.location, loc);
    const wantQunit = new URL(qunitTarget, expectOrigin).href;
    if (loc2 === wantQunit && (await get(loc2)).status === 200) return null;
  }
  return fail(p, first, `${loc} returned ${second.status}, need 200`);
}

async function mapPool(items, limit, fn) {
  const out = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const idx = next++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

function startWrangler() {
  return spawn('npx', ['wrangler', 'dev', '--port', '8787'], {
    cwd: repoRoot,
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

function stopWrangler(child) {
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    // already gone
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHttp(url, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(3000) });
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error(`${url} did not respond within ${ms} ms`);
}

async function run() {
  const opts = parseArgs(process.argv.slice(2));
  const paths = (await readFile(opts.file, 'utf8'))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  let child = null;
  let base = opts.base;
  if (!base) {
    child = startWrangler();
    base = LOCAL_BASE;
  }

  try {
    if (child) await waitForHttp(`${base}/blog/`, 60_000);

    const results = await mapPool(paths, CONCURRENCY, (p) =>
      opts.expectHostRedirect
        ? checkHostRedirect(base, opts.expectHostRedirect, p)
        : checkNormal(base, p),
    );
    const failures = results.filter(Boolean);

    for (const f of failures) {
      console.log(`FAIL ${f.path} status=${f.status} location=${f.location} ${f.reason}`);
    }
    const mode = opts.expectHostRedirect ? `host-redirect -> ${opts.expectHostRedirect}` : 'normal';
    console.log(`${mode} base=${base}: ${paths.length - failures.length}/${paths.length} passed, ${failures.length} failed`);
    process.exitCode = failures.length ? 1 : 0;
  } finally {
    if (child) stopWrangler(child);
  }
}

run().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
