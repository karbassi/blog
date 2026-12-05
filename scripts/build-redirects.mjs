#!/usr/bin/env node
// Redirect generator (AC2, T12).
//
// Reads docs/refresh/legacy-urls.csv (csv-parse) and post front matter (yaml, read directly, not via Astro) and emits:
//   public/_redirects                 in-site rules (paths under /blog): the two QUnit moves (R14)
//   docs/refresh/bulk-redirects.csv   Cloudflare Bulk Redirects import file (hosts tech., blog., karbassi.com only, R6)
//
// Bulk CSV format (Cloudflare "CSV file format for Bulk Redirects"): NO header row, 7 positional columns:
//   SOURCE_URL,TARGET_URL,STATUS_CODE,PRESERVE_QUERY_STRING,INCLUDE_SUBDOMAINS,SUBPATH_MATCHING,PRESERVE_PATH_SUFFIX
// Every entry: 301, FALSE, FALSE, TRUE, FALSE (R7). Sources have no scheme (match http and https) and no query (R8).
//
// Usage: node scripts/build-redirects.mjs [--check]
//   --check  regenerate in memory; exit 1 if the committed outputs differ.

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';
import { parse as parseYaml } from 'yaml';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CSV_PATH = path.join(repoRoot, 'docs/refresh/legacy-urls.csv');
export const REDIRECTS_PATH = path.join(repoRoot, 'public/_redirects');
export const BULK_PATH = path.join(repoRoot, 'docs/refresh/bulk-redirects.csv');
export const POSTS_DIR = path.join(repoRoot, 'src/content/posts');

export const ORIGIN = 'https://karbassi.com';
export const BULK_HOSTS = ['tech.karbassi.com', 'blog.karbassi.com', 'karbassi.com'];
export const P58 = {
  host: 'tech.karbassi.com',
  query: 'p=58',
  slug: 'twitter-style-text-counter-in-jquery',
};
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
const MD_RE = /\.mdx?$/;
const CLASSES = ['EXTERNAL:', 'UNMAPPED', 'INDEX:', 'FEED:', 'LOST:'];

const QUNIT = {
  '_pages/posts/2009-12-17/flatten-qunit.html': '/blog/posts/2009-12-17/flatten-qunit',
  '_pages/posts/2009-12-18/type-detection-qunit.html': '/blog/posts/2009-12-18/type-detection-qunit',
};

function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return out;
    throw err;
  }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

function frontMatter(file) {
  const text = readFileSync(file, 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  return parseYaml(m[1]) ?? {};
}

// slug -> { file (relative to POSTS_DIR), draft, personal }
export function loadPosts() {
  const posts = new Map();
  for (const file of walk(POSTS_DIR)) {
    if (!MD_RE.test(file)) continue;
    const rel = path.relative(POSTS_DIR, file).split(path.sep).join('/');
    const base = path.basename(file).replace(MD_RE, '');
    const name = base === 'index' ? path.basename(path.dirname(file)) : base;
    const slug = name.replace(DATE_PREFIX, '');
    const fm = frontMatter(file);
    posts.set(slug, { file: rel, draft: fm.draft === true, personal: rel.startsWith('personal/') });
  }
  return posts;
}

export function classify(newPostFile) {
  const token = String(newPostFile).trim().split(/\s+/)[0] ?? '';
  for (const c of CLASSES) if (token.startsWith(c)) return { cls: c.replace(':', ''), token };
  if (token.startsWith('_pages/')) return { cls: 'QUNIT', token };
  if (token.startsWith('_posts/')) return { cls: 'POST', token };
  if (token.startsWith('assets/')) return { cls: 'ASSET', token };
  return { cls: 'UNKNOWN', token };
}

export function loadRows() {
  const raw = parseCsv(readFileSync(CSV_PATH, 'utf8'), { columns: true, skip_empty_lines: true, relax_column_count: true });
  return raw.map((r, i) => {
    const u = new URL(r.old_url);
    const { cls, token } = classify(r.new_post_file);
    return {
      line: i + 2,
      oldUrl: r.old_url,
      scheme: u.protocol.replace(':', ''),
      host: u.hostname,
      path: u.pathname,
      query: u.search.replace(/^\?/, ''),
      cls,
      token,
    };
  });
}

function postSlugFromToken(token) {
  return path.basename(token).replace(MD_RE, '').replace(DATE_PREFIX, '');
}

// Absolute (or /blog-relative resolved to ORIGIN) target for a row; null for UNMAPPED/EXTERNAL.
export function targetFor(row, posts) {
  switch (row.cls) {
    case 'EXTERNAL':
    case 'UNMAPPED':
      return null;
    case 'INDEX':
      return `${ORIGIN}/blog/`;
    case 'FEED':
      return `${ORIGIN}/blog/feed.xml`;
    case 'LOST': {
      const slug = row.path.split('/').filter(Boolean)[3];
      const p = slug ? posts.get(slug) : undefined;
      return p && !p.draft ? `${ORIGIN}/blog/${slug}/` : `${ORIGIN}/blog/`;
    }
    case 'POST': {
      const slug = postSlugFromToken(row.token);
      const p = posts.get(slug);
      if (!p) throw new Error(`line ${row.line}: no post file for slug ${slug} (${row.token})`);
      return p.draft ? `${ORIGIN}/blog/` : `${ORIGIN}/blog/${slug}/`;
    }
    case 'ASSET': {
      const rel = row.token.replace(/^assets\//, '');
      if (!existsSync(path.join(repoRoot, 'public/assets', rel))) {
        throw new Error(`line ${row.line}: missing asset public/assets/${rel}`);
      }
      return `${ORIGIN}/blog/assets/${rel}`;
    }
    case 'QUNIT': {
      const t = QUNIT[row.token];
      if (!t) throw new Error(`line ${row.line}: unknown _pages target ${row.token}`);
      return `${ORIGIN}${t}`;
    }
    default:
      throw new Error(`line ${row.line}: cannot classify "${row.token}"`);
  }
}

function csvField(v) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function generate() {
  const posts = loadPosts();
  const rows = loadRows();
  const bulk = new Map(); // source -> target
  const nonBulk = []; // rows tested only by --live
  const counts = {};
  const p58 = [];
  const add = (source, target, why) => {
    const prev = bulk.get(source);
    if (prev && prev !== target) throw new Error(`conflicting targets for ${source}: ${prev} vs ${target} (${why})`);
    bulk.set(source, target);
  };

  for (const row of rows) {
    counts[row.cls] = (counts[row.cls] ?? 0) + 1;
    const target = targetFor(row, posts);
    row.target = target;
    if (target === null) continue;
    if (!BULK_HOSTS.includes(row.host)) {
      nonBulk.push(row);
      continue;
    }
    if (row.host === P58.host && row.path === '/' && row.query === P58.query) {
      p58.push(row);
      continue; // Single Redirect (R8): a Bulk source cannot carry a query string
    }
    const p = row.path;
    const isDir = p.endsWith('/');
    add(`${row.host}${p}`, target, `line ${row.line}`);
    if (isDir && p !== '/') add(`${row.host}${p.replace(/\/+$/, '')}`, target, `line ${row.line}`);
  }

  // R9 catch-alls and R10 archives.
  add('tech.karbassi.com/', `${ORIGIN}/blog/`, 'catch-all');
  add('blog.karbassi.com/', `${ORIGIN}/blog/`, 'catch-all');
  add('karbassi.com/blog/archives/', `${ORIGIN}/blog/`, 'R10');
  add('karbassi.com/blog/archives', `${ORIGIN}/blog/`, 'R10');

  const sources = [...bulk.keys()].sort();
  const bulkRows = sources.map((s) => ({ source: s, target: bulk.get(s) }));
  const bulkText = bulkRows.map((r) => [csvField(r.source), csvField(r.target), '301', 'FALSE', 'FALSE', 'TRUE', 'FALSE'].join(',')).join('\n') + '\n';

  const redirectLines = ['# generated by scripts/build-redirects.mjs'];
  for (const [from, to] of Object.entries(QUNIT)) {
    redirectLines.push(`/blog/${from} ${to} 301`);
  }
  // D36: path-preserving hosts (karbassi.github.io, www.ali.codes) arrive at karbassi.com/blog/<slug>/ with the path intact,
  // where a draft is a 404. Every draft post that is a target in the legacy CSV (any host) gets a 302 to /blog/.
  // 302, so the rule stops applying (after regeneration) once the post is published.
  const draftSlugs = new Set();
  for (const row of rows) {
    if (row.cls !== 'POST') continue;
    const slug = postSlugFromToken(row.token);
    if (posts.get(slug)?.draft) draftSlugs.add(slug);
  }
  for (const slug of [...draftSlugs].sort()) redirectLines.push(`/blog/${slug}/ /blog/ 302`);
  // Any CSV rows that are themselves /blog/... paths on this site (none today; karbassi.com/blog/archives* is a Bulk rule, R10).
  const redirectsText = redirectLines.join('\n') + '\n';
  const staticRules = redirectLines.filter((l) => l && !l.startsWith('#') && !l.includes('*') && !l.includes(':')).length;
  const dynamicRules = redirectLines.filter((l) => l && !l.startsWith('#') && (l.includes('*') || /\s:\w/.test(l))).length;
  if (staticRules > 2000) throw new Error(`_redirects: ${staticRules} static rules > 2000`);
  if (dynamicRules > 100) throw new Error(`_redirects: ${dynamicRules} dynamic rules > 100`);

  return { posts, rows, bulkRows, bulkText, redirectsText, staticRules, dynamicRules, nonBulk, p58, counts };
}

function main() {
  const check = process.argv.includes('--check');
  const g = generate();
  if (check) {
    const stale = [];
    const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);
    if (read(REDIRECTS_PATH) !== g.redirectsText) stale.push('public/_redirects');
    if (read(BULK_PATH) !== g.bulkText) stale.push('docs/refresh/bulk-redirects.csv');
    if (stale.length) {
      console.error(`stale generated files: ${stale.join(', ')}. Run: node scripts/build-redirects.mjs`);
      process.exit(1);
    }
    console.log('redirects up to date');
    return;
  }
  writeFileSync(REDIRECTS_PATH, g.redirectsText);
  writeFileSync(BULK_PATH, g.bulkText);
  const perHost = {};
  for (const r of g.bulkRows) perHost[r.source.split('/')[0]] = (perHost[r.source.split('/')[0]] ?? 0) + 1;
  console.log(`_redirects: ${g.staticRules} static, ${g.dynamicRules} dynamic`);
  console.log(`bulk-redirects.csv: ${g.bulkRows.length} rows`, perHost);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
