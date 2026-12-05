#!/usr/bin/env node
// Recover lost personal posts from the Wayback Machine as draft posts (T14, AC14, R1).
//
// Input: docs/refresh/legacy-urls.csv rows whose new_post_file first token starts with "LOST:".
// Output: src/content/posts/personal/YYYY-MM-DD-slug/index.md (+ images beside it),
//         docs/refresh/personal-recovery-log.md.
// Network: web.archive.org ONLY, <= 1 request/second, every response cached on disk.
// The fetched HTML is untrusted: it is parsed (cheerio), never executed.
//
// Usage: node scripts/recover-personal.mjs [--cache <dir>] [--limit N] [--only <slug>]

import { createHash } from 'node:crypto';
import https from 'node:https';
import { gunzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';
import { stringify as yamlStringify } from 'yaml';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = path.join(repoRoot, 'src/content/posts/personal');
const csvPath = path.join(repoRoot, 'docs/refresh/legacy-urls.csv');
const logPath = path.join(repoRoot, 'docs/refresh/personal-recovery-log.md');

const args = process.argv.slice(2);
const argVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const cacheDir = argVal('--cache') ?? '/tmp/blog-refresh/t14/cache';
const limit = argVal('--limit') ? Number(argVal('--limit')) : Infinity;
const only = argVal('--only');

const ALLOWED_HOST = 'web.archive.org';
const POST_RE = /^\/(\d{4})\/(\d{2})\/(\d{2})\/([^/]+)\/?$/;
const MIN_WORDS = 50;

// ---------- rate-limited, cached fetch (web.archive.org only) ----------

// Wayback raw captures sometimes carry a "content-encoding: gzip" header over an uncompressed body
// (or vice versa), which makes fetch() throw. Use https directly and gunzip by magic bytes.
function rawGet(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.hostname !== ALLOWED_HOST) return reject(new Error(`refusing non-Wayback host: ${u.hostname}`));
    const req = https.get(url, { headers: { 'user-agent': 'blog-recovery/1.0', 'accept-encoding': 'identity' }, timeout: 60000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects > 8) return reject(new Error('too many redirects'));
        const next = new URL(res.headers.location, url).href;
        return rawGet(next, redirects + 1).then(resolve, reject);
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let body = Buffer.concat(chunks);
        if (body[0] === 0x1f && body[1] === 0x8b) {
          try {
            body = gunzipSync(body);
          } catch {
            // keep as-is
          }
        }
        resolve({ status: res.statusCode, contentType: res.headers['content-type'] ?? '', body });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

let lastRequest = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cachedFetch(url, { binary = false } = {}) {
  const u = new URL(url);
  if (u.hostname !== ALLOWED_HOST) throw new Error(`refusing non-Wayback host: ${u.hostname}`);
  const key = createHash('sha256').update(url).digest('hex');
  const base = path.join(cacheDir, key);
  await mkdir(cacheDir, { recursive: true });
  try {
    const meta = JSON.parse(await readFile(`${base}.json`, 'utf8'));
    const body = await readFile(`${base}.bin`);
    return { ...meta, body };
  } catch {
    // not cached
  }
  let lastErr;
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = Math.max(0, lastRequest + 1100 - Date.now());
    if (wait) await sleep(wait);
    lastRequest = Date.now();
    try {
      const res = await rawGet(url);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        await sleep(2000 * 2 ** attempt);
        continue;
      }
      const body = res.body;
      if (body.length < 200000 && body.includes('Internet Archive: Temporarily Offline')) {
        lastErr = new Error('Wayback temporarily offline');
        await sleep(5000 * 2 ** attempt);
        continue;
      }
      const meta = { url, status: res.status, contentType: res.contentType };
      await writeFile(`${base}.bin`, body);
      await writeFile(`${base}.json`, JSON.stringify(meta));
      return { ...meta, body };
    } catch (err) {
      lastErr = err;
      await sleep(2000 * 2 ** attempt);
    }
  }
  return { url, status: 0, contentType: '', body: Buffer.alloc(0), error: String(lastErr) };
}

async function cdx(url, extra = '') {
  const q = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}${extra}&output=json&filter=statuscode:200&fl=timestamp,original,statuscode,mimetype`;
  const res = await cachedFetch(q);
  if (res.status !== 200) return { rows: [], error: res.error ?? `CDX HTTP ${res.status}` };
  try {
    const json = JSON.parse(res.body.toString('utf8') || '[]');
    return { rows: json.slice(1).map(([timestamp, original, statuscode, mimetype]) => ({ timestamp, original, statuscode, mimetype })) };
  } catch (err) {
    return { rows: [], error: `CDX parse: ${err.message}` };
  }
}

// ---------- decoding ----------

function decodeHtml(buf, contentType) {
  const head = buf.subarray(0, 4096).toString('latin1');
  let charset =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ??
    'utf-8';
  charset = charset.toLowerCase();
  if (charset === 'iso-8859-1' || charset === 'latin1' || charset === 'ascii') charset = 'windows-1252';
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

// ---------- extraction ----------

const BODY_SELECTORS = [
  '.singlepost .recent-post',
  '.entry-content',
  '.entrytext',
  '.entry',
  '.storycontent',
  '.post-content',
  '.postcontent',
  '.post-body',
  '.post .content',
  '.post',
  '.content',
  '#content',
];

const norm = (s) => s.replace(/&nbsp;|\s+/g, ' ').trim().toLowerCase();
const wordCount = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

const HEADING = 'h1, h2, h3, h4';
const CRUFT = '.postmetadata, .post-meta, .entry-meta, .meta, .comments, #comments, .commentlist, .navigation, #comment-container, #disqus_thread, #respond, .sharedaddy, .sociable, .addtoany_share_save_container, script, style, .date, .byline, .postdate, h2.posttitle, .posttitle, .entry-title, .storytitle, .post-title';

const normPath = (href, base) => {
  try {
    return new URL(href, base).pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
};

function extract(html, slug, permalinkPath, mode, baseUrl) {
  const $ = cheerio.load(html);
  $('iframe, embed, object').each((_, el) => {
    const src = $(el).attr('src') ?? $(el).attr('data') ?? $(el).find('param[name=movie], embed').first().attr('value') ?? $(el).find('embed').first().attr('src');
    if (src && /^(https?:)?\/\//.test(stripWayback(src))) $(el).replaceWith(`<p>Embedded media: <a href="${stripWayback(src).replace(/"/g, '%22')}">${stripWayback(src).replace(/[<>&"]/g, '')}</a></p>`);
    else $(el).remove();
  });
  $('script, style, noscript, form, link').remove();
  $('#wm-ipp-base, #wm-ipp, #donato').remove();
  $('*').contents().filter((_, n) => n.type === 'comment').remove();
  const want = permalinkPath.replace(/\/+$/, '');

  // Heading that links to the permalink = strong title match
  let $h = null;
  $('a[href]').each((_, a) => {
    if ($h) return;
    if (normPath($(a).attr('href'), baseUrl) !== want) return;
    const $head = $(a).closest(HEADING);
    if ($head.length) $h = $head.first();
  });
  if (!$h) {
    $('a[href]').each((_, a) => {
      if ($h) return;
      if (normPath($(a).attr('href'), baseUrl) !== want) return;
      const t = $(a).text().replace(/\s+/g, ' ').trim();
      if (t.length > 3 && !/comment|permalink|read more|continue|trackback/i.test(t)) $h = $(a);
    });
  }
  let title = '';
  let strong = false;
  if ($h) {
    title = $h.text().replace(/\s+/g, ' ').trim();
    strong = Boolean(title);
  }
  if (!title && mode === 'single') {
    // weak: heading/<title> sharing words with the slug
    const slugTokens = slug.replace(/-/g, ' ').toLowerCase().split(' ').filter((w) => w.length > 2);
    const matches = (t) => {
      const n = t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
      if (!slugTokens.length) return false;
      return slugTokens.filter((w) => n.includes(w)).length >= Math.max(1, Math.ceil(slugTokens.length / 2));
    };
    const cands = [];
    $(HEADING).each((_, el) => cands.push($(el).text().replace(/\s+/g, ' ').trim()));
    const pageTitle = $('title').first().text().trim();
    cands.push(...pageTitle.split(/\s+[»|\-–—:]+\s+/).map((x) => x.trim()));
    title = cands.find((t) => t && matches(t)) ?? '';
  }
  const titleMatched = Boolean(title);

  let $body = null;
  let bodySel = '';
  if (mode === 'listing') {
    if (!$h) return { ok: false, reason: 'permalink not in listing', title };
    const $block = $h.closest('.post, .recent-post, .hentry, article, .entry, .item, .blog-post');
    const others = (el) => el.find(HEADING).filter((_, x) => $(x).find('a[href]').length).length;
    if ($block.length && others($block) <= 1) {
      const inner = $block.find('.post-body, .entry-content, .entrytext, .storycontent, .post-content, .postcontent, .entry-body, .entrybody').first();
      $body = inner.length ? inner : $block;
      bodySel = inner.length ? 'listing:inner' : 'listing:block';
    } else {
      // siblings after the heading up to the next heading of the same level
      const $hh = $h.is(HEADING) ? $h : $h.parent();
      const tag = $hh.get(0).tagName;
      const wrap = $('<div></div>');
      $hh.nextUntil(tag).each((_, el) => wrap.append($(el).clone()));
      $body = wrap;
      bodySel = 'listing:siblings';
    }
  } else {
    for (const sel of BODY_SELECTORS) {
      const found = $(sel).first();
      if (found.length && wordCount(found.text()) >= 1) {
        $body = found;
        bodySel = sel;
        break;
      }
    }
  }
  if (!$body) return { ok: false, reason: 'no body container found', title };

  const $b = $body.clone();
  // Drop non-body bits inside the container
  $b.find(CRUFT).remove();
  $b.find('.related, .related-posts, #related, .yarpp-related').remove();
  $b.find('h2, h3, h4, p, strong').each((_, el) => {
    if (/^related posts:?$/i.test($(el).text().trim())) {
      $(el).nextAll('ul, ol').first().remove();
      $(el).remove();
    }
  });
  $b.find('h1, h2, h3, h4').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (title && norm(t) === norm(title)) $(el).remove();
  });
  // Date cross-check (best effort): look for a year in the post meta
  return { ok: true, title, titleMatched, strong, $b, $, bodySel };
}

// ---------- markdown ----------

function makeTurndown() {
  const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*' });
  td.keep(['sub', 'sup', 'kbd']);
  return td;
}

function safeName(name, used) {
  let n = decodeURIComponent(name).replace(/[?#].*$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'image';
  if (!/\.[a-z0-9]{2,5}$/.test(n)) n += '.jpg';
  let out = n;
  let i = 2;
  while (used.has(out)) {
    out = n.replace(/(\.[a-z0-9]+)$/, `-${i}$1`);
    i++;
  }
  used.add(out);
  return out;
}

function stripWayback(u) {
  // https://web.archive.org/web/20100101000000im_/http://host/x.jpg -> original
  const m = /^(?:https?:)?\/\/web\.archive\.org\/web\/\d+[a-z_]*\/(https?:\/\/.+)$/i.exec(u);
  return m ? m[1] : u;
}

let _global = null;
async function globalListings() {
  if (_global) return _global;
  const rows = [];
  for (const q of ['blog.karbassi.com/category/', 'blog.karbassi.com/page/', 'blog.karbassi.com/tag/']) {
    rows.push(...(await cdx(q, '&matchType=prefix&limit=2000')).rows);
  }
  rows.push(...(await cdx('blog.karbassi.com/', '&limit=500')).rows);
  const u = new Map();
  for (const c of rows) {
    if (!(/html/i.test(c.mimetype) || c.mimetype === 'warc/revisit')) continue;
    let p2;
    try {
      p2 = new URL(c.original).pathname;
    } catch {
      continue;
    }
    if (/\/feed\/?$|\/trackback|\.(css|js|png|jpe?g|gif)$/.test(p2)) continue;
    u.set(c.timestamp + c.original, c);
  }
  _global = [...u.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return _global;
}

// ---------- main ----------

function parseRows() {
  const rows = parseCsv(readFileSync_(csvPath), { columns: true, skip_empty_lines: true, relax_column_count: true });
  return rows;
}
import { readFileSync } from 'node:fs';
function readFileSync_(p) {
  return readFileSync(p, 'utf8');
}

async function main() {
  const rows = parseRows();
  const lost = rows.filter((r) => (r.new_post_file ?? '').trim().split(/\s+/)[0].startsWith('LOST:'));
  const stats = { rows: lost.length, posts: 0, recovered: 0, rejected: 0, noCapture: 0, skipped: 0, imagesSaved: 0, imagesMissing: 0 };
  const notes = [];
  const skippedLines = [];
  const imageMissing = [];
  const excerptNotes = [];
  const td = makeTurndown();
  const seenSlugs = new Map();

  let n = 0;
  for (const row of lost) {
    const oldUrl = row.old_url.trim();
    let pathname;
    try {
      pathname = new URL(oldUrl).pathname;
    } catch {
      stats.skipped++;
      skippedLines.push(`- ${oldUrl}: skipped, unparseable URL`);
      continue;
    }
    const m = POST_RE.exec(pathname);
    if (!m) {
      stats.skipped++;
      skippedLines.push(`- ${oldUrl}: skipped, not a post URL (page/category/tag/feed)`);
      continue;
    }
    const [, yyyy, mm, dd, slug] = m;
    if (only && slug !== only) continue;
    if (n >= limit) break;
    n++;
    stats.posts++;
    const date = `${yyyy}-${mm}-${dd}`;
    const folder = `${date}-${slug}`;
    if (seenSlugs.has(slug)) {
      stats.rejected++;
      notes.push(`- ${oldUrl}: rejected, duplicate slug "${slug}" also at ${seenSlugs.get(slug)}`);
      continue;
    }

    // CDX: one prefix query per month (cached). Single-post captures first, then month listings.
    const monthPrefix = `blog.karbassi.com/${yyyy}/${mm}/`;
    const pr = await cdx(monthPrefix, '&matchType=prefix&limit=300');
    const want = pathname.replace(/\/+$/, '');
    const listRe = new RegExp(`^/${yyyy}/${mm}(/page/\\d+)?$`);
    const dedupe = (arr) => {
      const u = new Map();
      for (const c of arr) if (!u.has(c.timestamp)) u.set(c.timestamp, c);
      return [...u.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    };
    const isHtml = (c) => /html/i.test(c.mimetype) || c.mimetype === 'warc/revisit';
    const pathOf = (c) => {
      try {
        return new URL(c.original).pathname.replace(/\/+$/, '');
      } catch {
        return '';
      }
    };
    const singles = dedupe(pr.rows.filter((c) => isHtml(c) && pathOf(c) === want));
    const listings = dedupe(pr.rows.filter((c) => isHtml(c) && listRe.test(pathOf(c))));
    let result = null;
    let excerptResult = null;
    const reasons = [];
    let tried = 0;
    const tryCapture = async (cap, mode) => {
      const rawUrl = `https://web.archive.org/web/${cap.timestamp}id_/${cap.original}`;
      const res = await cachedFetch(rawUrl);
      if (res.status !== 200 || !res.body.length) {
        reasons.push(`${mode} ${cap.timestamp}: HTTP ${res.status || res.error}`);
        return false;
      }
      const html = decodeHtml(res.body, res.contentType);
      if (mode === 'global' && !html.includes(want)) return false;
      tried++;
      const ex = extract(html, slug, pathname, mode === 'single' ? 'single' : 'listing', cap.original);
      if (!ex.ok) {
        reasons.push(`${mode} ${cap.timestamp}: ${ex.reason}`);
        return false;
      }
      if (!ex.titleMatched) {
        reasons.push(`${mode} ${cap.timestamp}: no title match`);
        return false;
      }
      const text = ex.$b.text().replace(/\s+/g, ' ').trim();
      const words = wordCount(text);
      const imgCount = ex.$b.find('img').length;
      if (words < MIN_WORDS && !(ex.strong && (imgCount > 0 || words >= 5))) {
        reasons.push(`${mode} ${cap.timestamp}: body ${words} words`);
        return false;
      }
      const excerpt = /\[(\.{3}|…)\]$/.test(text) || /(read more|more »|continue reading)[^a-z]*$/i.test(text);
      if (excerpt) {
        excerptResult ??= { cap, ex, words, mode, excerpt: true };
        return false;
      }
      result = { cap, ex, words, mode, excerpt: false };
      return true;
    };
    for (const c of singles.slice(0, 6)) if (await tryCapture(c, 'single')) break;
    if (!result) for (const c of listings.slice(0, 8)) if (await tryCapture(c, 'listing')) break;
    if (!result) {
      const g = await globalListings();
      for (const c of g) if (await tryCapture(c, 'global')) break;
    }
    if (!result && excerptResult) result = excerptResult;
    if (!result && !tried && !reasons.length) {
      stats.noCapture++;
      notes.push(`- ${oldUrl}: no capture${pr.error ? ` (${pr.error})` : ''}`);
      continue;
    }
    if (!result) {
      stats.rejected++;
      notes.push(`- ${oldUrl}: rejected, ${reasons.join('; ') || 'no usable capture'}`);
      process.stdout.write(`rej ${slug}: ${reasons.join('; ')}\n`);
      continue;
    }

    const { cap, ex } = result;
    const dir = path.join(outRoot, folder);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    // Images
    const used = new Set(['index.md']);
    const imgMap = new Map();
    const $b = ex.$b;
    const placeholders = [];
    const dropImage = ($, el, text) => {
      const token = `XXIMGNOTE${placeholders.length}XX`;
      placeholders.push(text.replace(/--+/g, '-').replace(/>/g, ''));
      const $a = $(el).closest('a');
      if ($a.length && !$a.text().trim()) $a.replaceWith(token);
      else $(el).replaceWith(token);
    };
    const imgs = $b.find('img').toArray();
    for (const el of imgs) {
      const src = ex.$(el).attr('src');
      if (!src) {
        ex.$(el).remove();
        continue;
      }
      let abs;
      try {
        abs = new URL(stripWayback(src), cap.original).href;
      } catch {
        dropImage(ex.$, el, `image dropped (bad src): ${src}`);
        stats.imagesMissing++;
        imageMissing.push(`- ${oldUrl}: ${src} (bad src)`);
        continue;
      }
      if (imgMap.has(abs)) {
        const nm = imgMap.get(abs);
        if (nm) ex.$(el).attr('src', `./${nm}`);
        else ex.$(el).remove();
        continue;
      }
      let saved = null;
      for (const mod of ['im_', 'id_']) {
        const r = await cachedFetch(`https://web.archive.org/web/${cap.timestamp}${mod}/${abs}`);
        if (r.status === 200 && r.body.length && !/text\/html/i.test(r.contentType)) {
          saved = r;
          break;
        }
      }
      if (saved) {
        const name = safeName(path.basename(new URL(abs).pathname), used);
        await writeFile(path.join(dir, name), saved.body);
        imgMap.set(abs, name);
        ex.$(el).attr('src', `./${name}`);
        ex.$(el).removeAttr('srcset');
        stats.imagesSaved++;
      } else {
        imgMap.set(abs, null);
        dropImage(ex.$, el, `image not in Wayback: ${abs}`);
        stats.imagesMissing++;
        imageMissing.push(`- ${oldUrl}: ${abs}`);
      }
    }
    // Links to Wayback-rewritten URLs -> originals
    $b.find('a[href]').each((_, a) => {
      const h = ex.$(a).attr('href');
      if (h) ex.$(a).attr('href', stripWayback(h));
    });

    let md = td.turndown($b.html() ?? '').replace(/\n{3,}/g, '\n\n').trim();
    md = md.replace(/ /g, ' ');
    md = md
      .replace(/^\[Comments? \(\d+\)\]\([^\n]*\)\s*$/gm, '')
      .replace(/^[A-Z][a-z]+ \d{1,2}(st|nd|rd|th)?, \d{4} by Ali Karbassi[^\n]*$/gm, '')
      .replace(/^#{2,4} Related Posts\s*\n(\s*\n)?(-\s+[^\n]*\n?)+/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    placeholders.forEach((t, i) => {
      md = md.replace(`XXIMGNOTE${i}XX`, `<!-- ${t} -->`);
    });
    if (md.replace(/XXIMGNOTE\d+XX/g, '').trim().split(/\s+/).filter(Boolean).length < 3 && !/!\[/.test(md)) {
      await rm(dir, { recursive: true, force: true });
      stats.rejected++;
      notes.push(`- ${oldUrl}: rejected, body empty after cleanup (${result.mode} capture ${cap.timestamp})`);
      continue;
    }
    const title = ex.title;
    const fm = yamlStringify({ title, date, type: 'article', tags: ['personal'], draft: true, legacy: true }, { lineWidth: 0 });
    const note = result.excerpt ? '<!-- Recovered from a Wayback listing excerpt; the full text was not captured. -->\n\n' : '';
    if (result.excerpt) excerptNotes.push(`- ${oldUrl}: excerpt only (${result.mode} capture ${cap.timestamp})`);
    await writeFile(path.join(dir, 'index.md'), `---\n${fm}---\n\n${note}${md}\n`);
    seenSlugs.set(slug, folder);
    stats.recovered++;
    process.stdout.write(`ok ${folder} (${result.words} words, ${result.mode} ${cap.timestamp} ${ex.bodySel})\n`);
  }

  if (only || limit !== Infinity) {
    console.log('partial run, log not written', stats);
    return;
  }

  const lines = [];
  lines.push('# Personal posts recovery log');
  lines.push('');
  lines.push('Generated by `scripts/recover-personal.mjs` from `docs/refresh/legacy-urls.csv` `LOST:` rows. Source: web.archive.org only.');
  lines.push('');
  lines.push('Notes: the AC14 threshold was lowered to 115 per D33 (the recoverable count). Excerpt-only drafts (listing excerpts, full text not captured) are listed under "Excerpt only" below; find them with `grep -l "Recovered from a Wayback listing excerpt" src/content/posts/personal/*/index.md`. Wayback went offline at the end of the run, so `?p=` and `/index.php` URL variants were not tried.');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- LOST rows: ${stats.rows}`);
  lines.push(`- Post URLs (/YYYY/MM/DD/slug/): ${stats.posts}`);
  lines.push(`- Recovered as drafts: ${stats.recovered}`);
  lines.push(`- Of which excerpt only (listing excerpt, full text not captured): ${excerptNotes.length}`);
  lines.push(`- Rejected (404/parked/under ${MIN_WORDS} words/no title match): ${stats.rejected}`);
  lines.push(`- No capture: ${stats.noCapture}`);
  lines.push(`- Skipped (non-post pages): ${stats.skipped}`);
  lines.push(`- Images saved: ${stats.imagesSaved}`);
  lines.push(`- Images missing from Wayback: ${stats.imagesMissing}`);
  lines.push('');
  lines.push('## Not recovered');
  lines.push('');
  lines.push(...(notes.length ? notes : ['- none']));
  lines.push('');
  lines.push('## Skipped');
  lines.push('');
  lines.push(...(skippedLines.length ? skippedLines : ['- none']));
  lines.push('');
  lines.push('## Excerpt only');
  lines.push('');
  lines.push(...(excerptNotes.length ? excerptNotes : ['- none']));
  lines.push('');
  lines.push('## Images missing');
  lines.push('');
  lines.push(...(imageMissing.length ? imageMissing : ['- none']));
  lines.push('');
  await writeFile(logPath, lines.join('\n'));
  console.log(stats);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
