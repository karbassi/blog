#!/usr/bin/env node
// Legacy URL checker (AC2, T12).
//
//   --dry   validate generation (default): independent expected targets vs generated Bulk rows, tree existence, host/loop rules.
//   --live  fetch every mapped legacy URL, follow redirects manually (max 3 hops), assert final URL == expected and status 200.
//           karbassi.github.io rows: <= 2 hops (GitHub -> www.ali.codes -> karbassi.com); www.ali.codes rows: 1 hop.
//           CP4 only. Do not run before the cutover.
//
// Expected targets here are computed independently of build-redirects.mjs's target logic (only the CSV/tree readers are shared),
// so a change to the generator's URL templates is caught.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, loadRows, repoRoot, BULK_HOSTS, ORIGIN, P58, POSTS_DIR } from './build-redirects.mjs';

const mode = process.argv.includes('--live') ? 'live' : 'dry';
const errors = [];
const fail = (m) => errors.push(m);

const MD_RE = /\.mdx?$/;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;

function isDraft(file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  return !!m && /^draft:\s*true\s*$/m.test(m[1]);
}

// Post lookup anywhere under src/content/posts (D32): flat YYYY-MM-DD-slug.md or folder YYYY-MM-DD-slug/index.md.
function personalPost(slug) {
  const stack = [POSTS_DIR];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name.replace(DATE_PREFIX, '') === slug) {
          const f = ['index.md', 'index.mdx'].map((n) => path.join(full, n)).find(existsSync);
          if (f) return { file: f, draft: isDraft(f) };
        }
        stack.push(full);
      } else if (MD_RE.test(e.name) && e.name.replace(MD_RE, '').replace(DATE_PREFIX, '') === slug) {
        return { file: full, draft: isDraft(full) };
      }
    }
  }
  return null;
}

// returns { target, exists: bool, note }
function expected(row) {
  switch (row.cls) {
    case 'INDEX':
      return { target: `${ORIGIN}/blog/`, exists: true };
    case 'FEED':
      return { target: `${ORIGIN}/blog/feed.xml`, exists: true };
    case 'LOST': {
      const slug = row.path.split('/').filter(Boolean)[3];
      const p = slug && personalPost(slug);
      return p && !p.draft ? { target: `${ORIGIN}/blog/${slug}/`, exists: true } : { target: `${ORIGIN}/blog/`, exists: true };
    }
    case 'POST': {
      const file = path.join(POSTS_DIR, row.token.replace(/^_posts\//, ''));
      if (!existsSync(file)) return { target: null, exists: false, note: `missing ${file}` };
      const slug = path.basename(file).replace(MD_RE, '').replace(DATE_PREFIX, '');
      return isDraft(file) ? { target: `${ORIGIN}/blog/`, exists: true } : { target: `${ORIGIN}/blog/${slug}/`, exists: true };
    }
    case 'ASSET': {
      const rel = row.token.replace(/^assets\//, '');
      return { target: `${ORIGIN}/blog/assets/${rel}`, exists: existsSync(path.join(repoRoot, 'public/assets', rel)), note: `public/assets/${rel}` };
    }
    case 'QUNIT': {
      const m = /^_pages\/posts\/(\d{4}-\d{2}-\d{2})\/([\w-]+)\.html$/.exec(row.token);
      if (!m) return { target: null, exists: false, note: `bad token ${row.token}` };
      return { target: `${ORIGIN}/blog/posts/${m[1]}/${m[2]}`, exists: existsSync(path.join(repoRoot, 'public/posts', m[1], `${m[2]}.html`)), note: row.token };
    }
    default:
      return null;
  }
}

function mappedRows(rows) {
  const out = [];
  for (const row of rows) {
    if (row.cls === 'EXTERNAL' || row.cls === 'UNMAPPED') continue;
    if (row.cls === 'UNKNOWN') {
      fail(`line ${row.line}: unclassifiable new_post_file "${row.token}"`);
      continue;
    }
    const e = expected(row);
    if (!e.exists || !e.target) {
      fail(`line ${row.line}: target missing in tree (${e.note ?? row.token})`);
      continue;
    }
    out.push({ ...row, expected: e.target, draftFallback: row.cls === 'POST' && e.target === `${ORIGIN}/blog/` });
  }
  return out;
}

function dry() {
  let g;
  try {
    g = generate();
  } catch (err) {
    fail(`generate() threw: ${err.message}`);
    return;
  }
  const rows = mappedRows(g.rows);
  const bulk = new Map(g.bulkRows.map((r) => [r.source, r.target]));

  // Host rule + no duplicate sources.
  const seen = new Set();
  for (const r of g.bulkRows) {
    const host = r.source.split('/')[0];
    if (!BULK_HOSTS.includes(host)) fail(`bulk source host not allowed: ${r.source}`);
    if (r.source.includes('?')) fail(`bulk source has a query string: ${r.source}`);
    if (seen.has(r.source)) fail(`duplicate bulk source: ${r.source}`);
    seen.add(r.source);
  }

  // Every mapped Bulk-host row has the expected target.
  let p58Seen = 0;
  const counts = {};
  for (const row of rows) {
    counts[row.cls] = (counts[row.cls] ?? 0) + 1;
    if (!BULK_HOSTS.includes(row.host)) continue;
    if (row.host === P58.host && row.path === '/' && row.query === P58.query) {
      p58Seen++;
      const want = `${ORIGIN}/blog/${P58.slug}/`;
      if (row.expected !== want) fail(`?p=58 row expects ${row.expected}, Single Redirect targets ${want}`);
      if (!existsSync(path.join(POSTS_DIR, '2008-10-27-' + P58.slug + '.md'))) fail(`?p=58 target post file missing`);
      continue;
    }
    const src = `${row.host}${row.path}`;
    const got = bulk.get(src);
    if (got === undefined) fail(`line ${row.line}: no bulk row for ${src}`);
    else if (got !== row.expected) fail(`line ${row.line}: ${src} -> ${got}, expected ${row.expected}`);
    if (row.path.endsWith('/') && row.path !== '/') {
      const bare = `${row.host}${row.path.replace(/\/+$/, '')}`;
      if (bulk.get(bare) !== row.expected) fail(`line ${row.line}: slash-less ${bare} -> ${bulk.get(bare)}, expected ${row.expected}`);
    }
  }
  // Live-only rows (karbassi.github.io, www.ali.codes) reach karbassi.com with the /blog/... path intact (ali.codes rule, step 3b).
  // That arrival path must serve the expected target, or be covered by a _redirects rule to it (D36).
  const redirectRules = new Map();
  for (const line of g.redirectsText.split('\n')) {
    const t = line.trim().split(/\s+/);
    if (t.length >= 2 && !t[0].startsWith('#')) redirectRules.set(t[0], t[1]);
  }
  let liveOnlyChecked = 0;
  for (const row of rows) {
    if (BULK_HOSTS.includes(row.host)) continue;
    liveOnlyChecked++;
    if (!row.path.startsWith('/blog')) {
      fail(`line ${row.line}: live-only row ${row.oldUrl} is not under /blog`);
      continue;
    }
    const arrival = `${ORIGIN}${row.path}`;
    const rule = redirectRules.get(row.path);
    if (rule !== undefined) {
      const dest = new URL(rule, ORIGIN).toString();
      if (dest !== row.expected) fail(`line ${row.line}: ${row.path} _redirects rule goes to ${dest}, expected ${row.expected}`);
    } else if (arrival !== row.expected) {
      fail(`line ${row.line}: ${row.oldUrl} arrives at ${arrival} (no _redirects rule), expected ${row.expected}`);
    }
    // Served directly: expected was already verified to exist in the tree (non-draft post / asset / QUnit / index / feed).
  }

  if (p58Seen !== 1) fail(`expected exactly 1 ?p=58 row, found ${p58Seen}`);

  // Catch-alls and archives.
  for (const s of ['tech.karbassi.com/', 'blog.karbassi.com/', 'karbassi.com/blog/archives/']) {
    if (bulk.get(s) !== `${ORIGIN}/blog/`) fail(`missing/wrong required bulk entry ${s}`);
  }

  // Loop safety: karbassi.com sources must never match /blog/ or a canonical post path (subpath matching is on).
  const canonical = ['/blog', ...[...g.posts].filter(([, p]) => !p.draft).map(([slug]) => `/blog/${slug}`)];
  for (const r of g.bulkRows) {
    const [host, ...rest] = r.source.split('/');
    if (host !== 'karbassi.com') continue;
    const p = '/' + rest.join('/');
    const base = p.replace(/\/+$/, '') || '/';
    if (!base.startsWith('/blog/archives') && !base.startsWith('/scripts/greasemonkey/')) fail(`karbassi.com source outside allowed prefixes: ${r.source}`);
    for (const c of canonical) {
      if (c === base || c.startsWith(base + '/') || base === '/') fail(`karbassi.com source ${r.source} would match canonical path ${c}/`);
    }
  }

  // Targets must never point at a draft's URL (R2).
  for (const r of g.bulkRows) {
    const m = /^https:\/\/karbassi\.com\/blog\/([a-z0-9-]+)\/$/.exec(r.target);
    if (!m) continue;
    const p = g.posts.get(m[1]);
    if (!p || p.draft) fail(`bulk target ${r.target} is missing or a draft (${r.source})`);
  }

  console.log('mapped rows by class:', counts);
  console.log('unmapped/external rows:', g.rows.filter((r) => r.cls === 'EXTERNAL' || r.cls === 'UNMAPPED').length);
  const perHost = {};
  for (const r of g.bulkRows) perHost[r.source.split('/')[0]] = (perHost[r.source.split('/')[0]] ?? 0) + 1;
  console.log('bulk rows:', g.bulkRows.length, perHost);
  console.log('live-only rows validated via arrival path:', liveOnlyChecked);
  console.log('not in bulk (live-only):', g.nonBulk.length,' single redirect (?p=58):', p58Seen);
  console.log(`_redirects: ${g.staticRules} static, ${g.dynamicRules} dynamic`);
}

async function fetchChain(url) {
  const hops = [];
  let cur = url;
  for (let i = 0; i <= 3; i++) {
    const res = await fetch(cur, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      hops.push({ url: cur, status: res.status });
      cur = new URL(res.headers.get('location'), cur).toString();
      continue;
    }
    return { hops, final: cur, status: res.status };
  }
  return { hops, final: cur, status: 0, tooMany: true };
}

async function live() {
  const g = generate();
  const rows = mappedRows(g.rows);
  const pathPreserving = (row) => row.host === 'karbassi.github.io' || row.host === 'www.ali.codes';
  // D36 exception: draft fallback on a path-preserving host takes one extra hop (/blog/<draft>/ -> /blog/).
  const isException = (row) => row.draftFallback && pathPreserving(row);
  const maxHops = (row) => (row.host === 'karbassi.github.io' ? 2 : row.host === 'www.ali.codes' ? 1 : 3) + (isException(row) ? 1 : 0);
  const hist = {};
  const exceptions = [];
  let next = 0;
  async function worker() {
    while (next < rows.length) {
      const row = rows[next++];
      try {
        const r = await fetchChain(row.oldUrl);
        const n = r.hops.length;
        hist[n] = (hist[n] ?? 0) + 1;
        if (r.tooMany) fail(`${row.oldUrl}: more than 3 hops`);
        else if (r.final !== row.expected) fail(`${row.oldUrl}: ended at ${r.final}, expected ${row.expected}`);
        else if (r.status !== 200) fail(`${row.oldUrl}: final status ${r.status}`);
        else if (n > maxHops(row)) fail(`${row.oldUrl}: ${n} hops, max ${maxHops(row)}`);
        else if (isException(row)) exceptions.push(`${row.oldUrl}: ${n} hops`);
      } catch (err) {
        fail(`${row.oldUrl}: ${err.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`checked ${rows.length} rows; hop histogram:`, hist);
  for (const x of exceptions) console.log(`exception (D36): ${x}`);
}

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/check-legacy.mjs [--dry | --live]');
  process.exit(0);
}
if (mode === 'live') await live();
else dry();

if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors.slice(0, 50)) console.error(' - ' + e);
  if (errors.length > 50) console.error(` ... and ${errors.length - 50} more`);
  process.exit(1);
}
console.log(`check-legacy --${mode}: OK`);
