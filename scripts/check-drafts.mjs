#!/usr/bin/env node
// Draft-leak check (AC7, R1, R15).
//
// A post is a draft when its front matter has `draft: true`. Its slug is the filename minus the
// YYYY-MM-DD- prefix and extension; for index.md(x) inside a folder, the folder name is used.
// Fails if any draft slug appears in dist/ as:
//   - a directory dist/<slug>/
//   - the URL string /blog/<slug>/ (matches absolute https://karbassi.com/blog/<slug>/ too) in any
//     dist/**/*.html, dist/feed.xml, dist/feed.json or dist/sitemap*.xml
//   - a file in dist/ with the same sha256 as a non-markdown file in a draft's folder (R1)
// Bare slugs are never matched (R15: `google` collides with a tag name).

import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(repoRoot, 'src/content/posts');
const distDir = path.join(repoRoot, 'dist');
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
const MD_RE = /\.mdx?$/;

async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const out = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function frontMatter(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*$/m.exec(text);
  if (!m) return {};
  return parse(m[1]) ?? {};
}

function slugFor(file) {
  const stem = path.basename(file, path.extname(file));
  let name = stem;
  if (stem === 'index' && path.dirname(file) !== postsDir) {
    name = path.basename(path.dirname(file));
  }
  return name.replace(DATE_PREFIX, '');
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function sha256(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

async function main() {
  if (!(await exists(distDir))) {
    console.error('dist/ not found; run npm run build first');
    process.exitCode = 1;
    return;
  }

  const postFiles = (await walk(postsDir)).filter((f) => MD_RE.test(f));
  const drafts = [];
  let parseFailures = 0;
  for (const file of postFiles) {
    let data;
    try {
      data = frontMatter(await readFile(file, 'utf8'));
    } catch (err) {
      console.log(`FAIL cannot parse front matter ${path.relative(repoRoot, file)}: ${err.message}`);
      parseFailures++;
      continue;
    }
    if (data && data.draft === true) {
      const isFolderPost = path.basename(file, path.extname(file)) === 'index' && path.dirname(file) !== postsDir;
      drafts.push({ file, slug: slugFor(file), folder: isFolderPost ? path.dirname(file) : null });
    }
  }

  const imageHashes = new Map();
  for (const draft of drafts) {
    if (!draft.folder) continue;
    const siblings = (await walk(draft.folder)).filter((f) => !MD_RE.test(f));
    for (const f of siblings) {
      const h = await sha256(f);
      if (!imageHashes.has(h)) imageHashes.set(h, []);
      imageHashes.get(h).push(path.relative(repoRoot, f));
    }
  }

  const leaks = [];
  const rel = (p) => path.relative(repoRoot, p);

  for (const draft of drafts) {
    if (await exists(path.join(distDir, draft.slug))) {
      leaks.push(`DIR dist/${draft.slug}/ (draft ${rel(draft.file)})`);
    }
  }

  const distFiles = await walk(distDir);
  const textTargets = distFiles.filter((f) => {
    const name = path.relative(distDir, f);
    return name.endsWith('.html') || name === 'feed.xml' || name === 'feed.json' || /^sitemap[^/]*\.xml$/.test(name);
  });
  for (const file of textTargets) {
    const text = await readFile(file, 'utf8');
    for (const draft of drafts) {
      const needle = `/blog/${draft.slug}/`;
      if (text.includes(needle)) {
        leaks.push(`URL dist/${path.relative(distDir, file)} contains "${needle}" (draft ${rel(draft.file)})`);
      }
    }
  }

  if (imageHashes.size) {
    for (const file of distFiles) {
      const h = await sha256(file);
      const sources = imageHashes.get(h);
      if (sources) {
        leaks.push(`IMAGE dist/${path.relative(distDir, file)} identical to ${sources.join(', ')}`);
      }
    }
  }

  for (const leak of leaks) console.log(`LEAK ${leak}`);
  const slugs = drafts.map((d) => d.slug);
  console.log(`drafts checked: ${drafts.length}${slugs.length ? ` (${slugs.join(', ')})` : ''}; posts parsed: ${postFiles.length}`);
  console.log(`leaks: ${leaks.length}${parseFailures ? `; parse failures: ${parseFailures}` : ''}`);
  process.exitCode = leaks.length || parseFailures ? 1 : 0;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
