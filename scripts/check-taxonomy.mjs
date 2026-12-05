#!/usr/bin/env node
// Taxonomy check (AC5). Reads src/content/posts and dist/.
//  (a) every non-draft post has >=1 tag; top-level posts only use the fixed vocabulary
//      (any post with `legacy: true` may also use "personal"), at most 3 tags per post
//  (b) dist/tags/<tagSlug>/index.html exists for every used tag, plus tags, archive, notes, links indexes
//  (c) each tag page links exactly the posts with that tag (/blog/<slug>/ links)
//  (d) the archive and the home page each link every published post

import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(repoRoot, 'src/content/posts');
const distDir = path.join(repoRoot, 'dist');
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
const MD_RE = /\.mdx?$/;
const VOCAB = new Set('mac linux windows javascript jquery bash git web css ruby apps facebook google tips humor'.split(' '));

const tagSlug = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

function slugFor(file) {
  const stem = path.basename(file, path.extname(file));
  const name = stem === 'index' && path.dirname(file) !== postsDir ? path.basename(path.dirname(file)) : stem;
  return name.replace(DATE_PREFIX, '');
}

function frontMatter(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*$/m.exec(text);
  return (m && parse(m[1])) || {};
}

function postLinks(html) {
  const found = new Set();
  for (const m of html.matchAll(/href="(?:https?:\/\/[^/"]+)?\/blog\/([^/"#?]+)\/"/g)) found.add(m[1]);
  return found;
}

const failures = [];
const fail = (msg) => failures.push(msg);

async function main() {
  if (!(await exists(distDir))) {
    console.error('dist/ not found; run npm run build first');
    process.exitCode = 1;
    return;
  }

  const posts = [];
  for (const file of (await walk(postsDir)).filter((f) => MD_RE.test(f))) {
    const rel = path.relative(postsDir, file);
    let data;
    try {
      data = frontMatter(await readFile(file, 'utf8'));
    } catch (err) {
      fail(`cannot parse front matter ${rel}: ${err.message}`);
      continue;
    }
    if (data.draft === true) continue;
    posts.push({ rel, slug: slugFor(file), tags: Array.isArray(data.tags) ? data.tags : [], legacy: data.legacy === true });
  }

  // (a)
  for (const p of posts) {
    if (!p.tags.length) fail(`(a) no tags: ${p.rel}`);
    if (p.tags.length > 3) fail(`(a) more than 3 tags (${p.tags.length}): ${p.rel}`);
    for (const t of p.tags) {
      if (typeof t !== 'string' || !t.trim()) fail(`(a) invalid tag in ${p.rel}`);
      else if (!VOCAB.has(t) && !(p.legacy && t === 'personal')) fail(`(a) tag "${t}" not in vocabulary: ${p.rel}`);
    }
  }

  // (b)
  const byTag = new Map();
  for (const p of posts) {
    for (const t of p.tags) {
      const key = tagSlug(t);
      if (!byTag.has(key)) byTag.set(key, new Set());
      byTag.get(key).add(p.slug);
    }
  }
  for (const f of ['tags', 'archive', 'notes', 'links']) {
    if (!(await exists(path.join(distDir, f, 'index.html')))) fail(`(b) missing dist/${f}/index.html`);
  }
  for (const [key, slugs] of byTag) {
    const file = path.join(distDir, 'tags', key, 'index.html');
    if (!(await exists(file))) {
      fail(`(b) missing dist/tags/${key}/index.html`);
      continue;
    }
    // (c)
    const linked = postLinks(await readFile(file, 'utf8'));
    const reserved = new Set(['tags', 'archive', 'notes', 'links']);
    const got = new Set([...linked].filter((s) => !reserved.has(s)));
    const missing = [...slugs].filter((s) => !got.has(s));
    const extra = [...got].filter((s) => !slugs.has(s));
    if (missing.length) fail(`(c) tag "${key}" page missing: ${missing.join(', ')}`);
    if (extra.length) fail(`(c) tag "${key}" page has extra: ${extra.join(', ')}`);
  }

  // (d)
  for (const [name, file] of [
    ['archive', path.join(distDir, 'archive', 'index.html')],
    ['home', path.join(distDir, 'index.html')],
  ]) {
    if (!(await exists(file))) continue;
    const linked = postLinks(await readFile(file, 'utf8'));
    for (const p of posts) if (!linked.has(p.slug)) fail(`(d) ${name} missing /blog/${p.slug}/`);
  }

  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(`posts: ${posts.length}; tags: ${byTag.size}; failures: ${failures.length}`);
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
