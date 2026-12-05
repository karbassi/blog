#!/usr/bin/env node
// LLM Markdown check: dist/<slug>.md, dist/llms.txt, dist/llms-full.txt.
//   - every published post has a dist/<slug>.md starting with "# " and carrying its URL line
//   - no draft has a dist/<slug>.md, and no draft URL (/blog/<slug>/ or /blog/<slug>.md) appears in
//     any .md file, llms.txt or llms-full.txt
//   - llms.txt has an H1, a blockquote summary, and one .md link per published post
//   - every karbassi.com/blog link in llms.txt resolves to a file in dist/
//   - llms-full.txt holds every published post

import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(repoRoot, 'src/content/posts');
const distDir = path.join(repoRoot, 'dist');
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
const BLOG = 'https://karbassi.com/blog/';

const failures = [];
const fail = (msg) => failures.push(msg);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function slugFor(file) {
  const stem = path.basename(file, path.extname(file));
  const name = stem === 'index' && path.dirname(file) !== postsDir ? path.basename(path.dirname(file)) : stem;
  return name.replace(DATE_PREFIX, '');
}

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

async function read(name) {
  try {
    return await readFile(path.join(distDir, name), 'utf8');
  } catch {
    fail(`dist/${name} not found; run npm run build first`);
    return null;
  }
}

// Map an absolute blog URL to the dist file Workers static assets would serve for it.
async function resolves(url) {
  const rel = decodeURIComponent(new URL(url).pathname.slice('/blog/'.length));
  const target = rel === '' || rel.endsWith('/') ? path.join(distDir, rel, 'index.html') : path.join(distDir, rel);
  return isFile(target);
}

function draftLeaks(name, text, drafts) {
  for (const slug of drafts) {
    for (const needle of [`/blog/${slug}/`, `/blog/${slug}.md`]) {
      if (text.includes(needle)) fail(`${name}: draft URL ${needle} present`);
    }
  }
}

async function main() {
  const published = [];
  const drafts = [];
  for (const file of (await walk(postsDir)).filter((f) => /\.mdx?$/.test(f))) {
    const text = await readFile(file, 'utf8');
    const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*$/m.exec(text);
    const data = (m && parse(m[1])) || {};
    (data.draft === true ? drafts : published).push(slugFor(file));
  }

  for (const slug of published) {
    const name = `${slug}.md`;
    const md = await read(name);
    if (md === null) continue;
    if (!md.startsWith('# ')) fail(`${name}: does not start with an H1 (front matter not stripped?)`);
    if (!md.includes(`URL: ${BLOG}${slug}/`)) fail(`${name}: missing URL line`);
  }
  for (const slug of drafts) {
    if (await isFile(path.join(distDir, `${slug}.md`))) fail(`dist/${slug}.md exists for a draft`);
  }
  for (const file of (await walk(distDir)).filter((f) => f.endsWith('.md'))) {
    draftLeaks(path.relative(distDir, file), await readFile(file, 'utf8'), drafts);
  }

  const llms = await read('llms.txt');
  const full = await read('llms-full.txt');

  let linkCount = 0;
  if (llms !== null) {
    draftLeaks('llms.txt', llms, drafts);
    const lines = llms.split('\n');
    if (!/^# \S/.test(lines[0] ?? '')) fail('llms.txt: first line is not an H1');
    if (!lines.some((l) => /^> \S/.test(l))) fail('llms.txt: blockquote summary missing');
    const links = [...llms.matchAll(/https:\/\/karbassi\.com\/blog\/[^)\s]*/g)].map((m) => m[0]);
    linkCount = links.length;
    for (const url of links) {
      if (!(await resolves(url))) fail(`llms.txt: ${url} does not resolve in dist/`);
    }
    const mdLinks = new Set(links.filter((u) => u.endsWith('.md')));
    for (const slug of published) {
      if (!mdLinks.has(`${BLOG}${slug}.md`)) fail(`llms.txt: no link to ${slug}.md`);
    }
    if (mdLinks.size !== published.length) fail(`llms.txt: ${mdLinks.size} .md links, expected ${published.length}`);
  }

  if (full !== null) {
    draftLeaks('llms-full.txt', full, drafts);
    for (const slug of published) {
      if (!full.includes(`URL: ${BLOG}${slug}/`)) fail(`llms-full.txt: post ${slug} missing`);
    }
  }

  // Production drops the charset unless public/_headers sets it (wrangler dev adds it, so the CI curl
  // probe alone can't catch a missing rule).
  const headers = await read('_headers');
  if (headers !== null) {
    const rules = [
      ['/blog/*.md', 'text/markdown; charset=utf-8'],
      ['/blog/llms.txt', 'text/plain; charset=utf-8'],
      ['/blog/llms-full.txt', 'text/plain; charset=utf-8'],
    ];
    for (const [route, type] of rules) {
      const block = new RegExp(`^${route.replace(/[.*]/g, '\\$&')}[ \\t]*\\n(?:[ \\t]+.*\\n)*?[ \\t]+Content-Type:[ \\t]*${type.replace(/[.]/g, '\\.')}[ \\t]*$`, 'mi');
      if (!block.test(headers)) fail(`_headers: no "Content-Type: ${type}" rule for ${route}`);
    }
  }

  console.log(`posts: ${published.length} published, ${drafts.length} draft; llms.txt blog links: ${linkCount}`);
  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(failures.length ? `${failures.length} failure(s)` : 'OK');
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
