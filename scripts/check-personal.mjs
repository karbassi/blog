#!/usr/bin/env node
// Personal-drafts check (AC14, R1).
//
// - >= MIN folders in src/content/posts/personal/, each with index.md
// - every index.md: draft: true, legacy: true, tags include "personal", non-empty title,
//   date equals the folder's YYYY-MM-DD, slug (folder minus date) equals a LOST post slug in
//   docs/refresh/legacy-urls.csv
// - every relative image reference in the Markdown resolves to a file in the same folder
// - nothing under public/assets/img/personal/
// Exit 1 on any failure. A shortfall against MIN prints what is short and why (see the log).

import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';
import { parse as parseYaml } from 'yaml';

const MIN = 115; // D33: lowered from 130 to the recoverable count
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const personalDir = path.join(repoRoot, 'src/content/posts/personal');
const csvPath = path.join(repoRoot, 'docs/refresh/legacy-urls.csv');
const logPath = path.join(repoRoot, 'docs/refresh/personal-recovery-log.md');
const publicDir = path.join(repoRoot, 'public/assets/img/personal');

const failures = [];
const fail = (msg) => failures.push(msg);

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

const csvSlugs = new Map();
{
  const rows = parseCsv(await readFile(csvPath, 'utf8'), { columns: true, skip_empty_lines: true, relax_column_count: true });
  for (const r of rows) {
    if (!(r.new_post_file ?? '').trim().split(/\s+/)[0].startsWith('LOST:')) continue;
    const m = /^\/(\d{4})\/(\d{2})\/(\d{2})\/([^/]+)\/?$/.exec(new URL(r.old_url.trim()).pathname);
    if (m) csvSlugs.set(m[4], `${m[1]}-${m[2]}-${m[3]}`);
  }
}

let entries = [];
try {
  entries = (await readdir(personalDir, { withFileTypes: true })).filter((e) => e.isDirectory());
} catch {
  fail(`missing directory ${path.relative(repoRoot, personalDir)}`);
}
// stray files directly in personal/ (drafts must be folders)
try {
  for (const e of await readdir(personalDir, { withFileTypes: true })) {
    if (!e.isDirectory()) fail(`stray file in personal/ (must be a folder): ${e.name}`);
  }
} catch {
  // already reported
}

const FOLDER_RE = /^(\d{4}-\d{2}-\d{2})-(.+)$/;
const IMG_RE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const HTML_IMG_RE = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;
const seenSlugs = new Set();
let ok = 0;

for (const e of entries) {
  const folder = e.name;
  const dir = path.join(personalDir, folder);
  const fm = FOLDER_RE.exec(folder);
  if (!fm) {
    fail(`${folder}: folder name is not YYYY-MM-DD-slug`);
    continue;
  }
  const [, folderDate, slug] = fm;
  if (seenSlugs.has(slug)) fail(`${folder}: duplicate slug`);
  seenSlugs.add(slug);
  if (!csvSlugs.has(slug)) fail(`${folder}: slug "${slug}" is not a LOST post slug in legacy-urls.csv`);
  else if (csvSlugs.get(slug) !== folderDate) fail(`${folder}: folder date ${folderDate} differs from CSV URL date ${csvSlugs.get(slug)}`);

  const indexPath = path.join(dir, 'index.md');
  let src;
  try {
    src = await readFile(indexPath, 'utf8');
  } catch {
    fail(`${folder}: missing index.md`);
    continue;
  }
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(src);
  if (!m) {
    fail(`${folder}: no front matter`);
    continue;
  }
  let data;
  try {
    data = parseYaml(m[1]) ?? {};
  } catch (err) {
    fail(`${folder}: front matter YAML error: ${err.message}`);
    continue;
  }
  let bad = false;
  const need = (cond, msg) => {
    if (!cond) {
      fail(`${folder}: ${msg}`);
      bad = true;
    }
  };
  need(data.draft === true, `draft must be true (got ${JSON.stringify(data.draft)})`);
  need(data.legacy === true, `legacy must be true (got ${JSON.stringify(data.legacy)})`);
  need(Array.isArray(data.tags) && data.tags.includes('personal'), 'tags must include "personal"');
  need(typeof data.title === 'string' && data.title.trim().length > 0, 'title must be non-empty');
  const d = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date ?? '');
  need(d === folderDate, `date ${d} does not match folder date ${folderDate}`);
  need(m[2].trim().length > 0, 'empty body');

  const refs = [...m[2].matchAll(IMG_RE)].map((x) => x[1]).concat([...m[2].matchAll(HTML_IMG_RE)].map((x) => x[1]));
  for (const ref of refs) {
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith('data:')) {
      fail(`${folder}: remote image reference ${ref} (images must be local)`);
      bad = true;
      continue;
    }
    if (!ref.startsWith('./') || ref.includes('..')) {
      fail(`${folder}: image reference must be relative "./file": ${ref}`);
      bad = true;
      continue;
    }
    if (!(await exists(path.join(dir, decodeURIComponent(ref))))) {
      fail(`${folder}: image reference does not resolve: ${ref}`);
      bad = true;
    }
  }
  if (!bad) ok++;
}

if (await exists(publicDir)) fail(`${path.relative(repoRoot, publicDir)} must not exist (R1: draft images live beside the draft)`);

if (entries.length < MIN) {
  let reason = '';
  try {
    const log = await readFile(logPath, 'utf8');
    reason = ` See ${path.relative(repoRoot, logPath)} for the per-URL reasons.`;
    const counts = [...log.matchAll(/^- (Post URLs[^:]*|Recovered as drafts|Rejected[^:]*|No capture|Skipped[^:]*): (\d+)/gm)].map((x) => `${x[1]}=${x[2]}`).join(', ');
    if (counts) reason += ` Log counts: ${counts}.`;
  } catch {
    reason = ' No recovery log found; run scripts/recover-personal.mjs.';
  }
  fail(`only ${entries.length} personal drafts, need >= ${MIN} (short by ${MIN - entries.length}).${reason}`);
}

if (failures.length) {
  console.error(`check-personal: FAIL (${failures.length})`);
  for (const f of failures.slice(0, 60)) console.error(`  - ${f}`);
  if (failures.length > 60) console.error(`  ... and ${failures.length - 60} more`);
  process.exit(1);
}
console.log(`check-personal: OK (count ${entries.length} >= ${MIN}; ${ok} drafts, all draft:true legacy:true tag personal, images resolve)`);
