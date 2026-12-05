#!/usr/bin/env node
// Jekyll -> Astro post migration. Usage: node scripts/migrate-posts.mjs [--check]
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, '_posts');
const OUT = join(root, 'src/content/posts');
const EXPECTED = 67;

// Hosts verified to answer over HTTPS (curl without TLS error, non-5xx).
const HTTPS_HOSTS = new Set([
  'amarok.kde.org','aurgasm.us','conky.sourceforge.net','craig.stanton.net.nz','daringfireball.net',
  'developer.android.com','developer.apple.com','docs.google.com','doubletwist.com','en.wikipedia.org',
  'facebook.com','feeds.feedburner.com','forums.androidcentral.com','gist.github.com','github.com',
  'google.com','guides.macrumors.com','hcsoftware.sourceforge.net','icculus.org','last.fm',
  'lifehacker.com','lipidity.com','macromates.com','maps.google.com','perian.org','picasaweb.google.com',
  'plugins.jquery.com','sourceforge.net','support.apple.com','svn.macports.org','trac.macports.org',
  'tremulous.net','us.php.net','userscripts.org','wakaba.c3.cx','webkit.org','www.apple.com',
  'www.bernhard-baehr.de','www.facebook.com','www.firefox.com','www.flickr.com','www.getfirebug.com',
  'www.gnome.org','www.google.com','www.imdb.com','www.joshstaiger.org','www.karbassi.com','www.last.fm',
  'www.machangout.com','www.mozilla.com','www.myspace.com','www.php.net','www.pidgin.im','www.pullsoft.com',
  'www.techcrunch.com','www.thespanner.co.uk','www.transmissionbt.com','www.tuaw.com','www.twitter.com',
  'www.ubuntu.com','www.videolan.org','www.w3.org','www.webkit.org','www.yahoo.com','www.youtube.com',
]);

const SPLIT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

function splitPost(text, name) {
  const m = SPLIT.exec(text);
  if (!m) throw new Error(`${name}: no front matter`);
  return { fm: YAML.parse(m[1]), body: text.slice(m[0].length) };
}

function stringifyFm(fm) {
  return YAML.stringify(fm, { lineWidth: 0 });
}

function check() {
  const errors = [];
  if (!existsSync(OUT)) {
    console.error(`missing ${OUT}`);
    process.exit(1);
  }
  const files = readdirSync(OUT, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  if (files.length !== EXPECTED) errors.push(`expected ${EXPECTED} files, found ${files.length}`);
  for (const f of files) {
    const text = readFileSync(join(OUT, f), 'utf8');
    if (text.includes('tech.karbassi.com')) errors.push(`${f}: contains tech.karbassi.com`);
    let fm;
    try {
      fm = splitPost(text, f).fm;
    } catch (e) {
      errors.push(`${f}: ${e.message}`);
      continue;
    }
    for (const k of ['title', 'date', 'type', 'tags']) {
      if (fm?.[k] === undefined || fm[k] === null || fm[k] === '') errors.push(`${f}: missing ${k}`);
    }
    if ('layout' in (fm ?? {}) || 'published' in (fm ?? {})) errors.push(`${f}: stale layout/published key`);
  }
  const fg = join(OUT, '2007-01-13-free-games.md');
  if (!existsSync(fg)) errors.push('free-games missing');
  else if (splitPost(readFileSync(fg, 'utf8'), 'free-games').fm.draft !== true) errors.push('free-games not draft: true');
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`FAIL (${errors.length} errors)`);
    process.exit(1);
  }
  console.log(`OK: ${files.length} posts valid`);
}

function migrate() {
  const files = readdirSync(SRC).filter((f) => f.endsWith('.md')).sort();
  const slugs = new Set(files.map((f) => f.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '')));
  const imgRoots = [join(root, 'public/assets/img/posts'), join(root, 'assets/img/posts')];
  const problems = [];
  const rewrites = [];
  const converted = new Map();
  mkdirSync(OUT, { recursive: true });

  const rewriteTech = (body, name) =>
    body
      .replace(/http:\/\/tech\.karbassi\.com\/images\/posts\/(\d{4}-\d{2}-\d{2})\/([^\s)"'<>]+)/g, (m, d, file) => {
        if (!imgRoots.some((r) => existsSync(join(r, d, file)))) problems.push(`${name}: missing image ${d}/${file}`);
        const n = `/blog/assets/img/posts/${d}/${file}`;
        rewrites.push([m, n]);
        return n;
      })
      .replace(/http:\/\/tech\.karbassi\.com\/static\/posts\/(2009-12-17)\/flatten-qunit\.html/g, (m) => {
        const n = '/blog/posts/2009-12-17/flatten-qunit';
        rewrites.push([m, n]);
        return n;
      })
      .replace(/http:\/\/tech\.karbassi\.com\/static\/posts\/(2009-12-18)\/type-detection-qunit\.html/g, (m) => {
        const n = '/blog/posts/2009-12-18/type-detection-qunit';
        rewrites.push([m, n]);
        return n;
      })
      .replace(/http:\/\/tech\.karbassi\.com\/(\d{4})\/(\d{2})\/(\d{2})\/([a-z0-9-]+)\/(?:\?dsq=\d+)?(?:#comment-\d+)?/g, (m, y, mo, d, slug) => {
        if (!slugs.has(slug)) problems.push(`${name}: no post for slug ${slug}`);
        const n = `/blog/${slug}/`;
        rewrites.push([m, n]);
        return n;
      })
      .replace(/http:\/\/tech\.karbassi\.com\/(?![\w])/g, (m) => {
        rewrites.push([m, '/blog/']);
        return '/blog/';
      });

  // https upgrade outside fenced/indented/inline code, skipping wildcard patterns.
  const upgradeHttps = (body) => {
    let fence = null;
    return body
      .split('\n')
      .map((line) => {
        const fm = /^\s*(```+|~~~+)/.exec(line);
        if (fence) {
          if (fm && fm[1][0] === fence[0] && fm[1].length >= fence.length) fence = null;
          return line;
        }
        if (fm) {
          fence = fm[1];
          return line;
        }
        if (/^(?: {4}|\t)/.test(line)) return line;
        return line
          .split(/(`[^`]*`)/)
          .map((seg, i) =>
            i % 2 === 1
              ? seg
              : seg.replace(/http:\/\/([A-Za-z0-9.-]+)(?![A-Za-z0-9.*-])/g, (m, host) => {
                  if (!HTTPS_HOSTS.has(host)) return m;
                  converted.set(host, (converted.get(host) ?? 0) + 1);
                  return `https://${host}`;
                }),
          )
          .join('');
      })
      .join('\n');
  };

  for (const f of files) {
    const text = readFileSync(join(SRC, f), 'utf8');
    const { fm, body: rawBody } = splitPost(text, f);
    const fileDate = /^(\d{4}-\d{2}-\d{2})-/.exec(f)[1];
    const out = {};
    out.title = fm.title;
    out.date = fm.date ?? fileDate;
    out.type = 'article';
    out.tags = [];
    for (const [k, v] of Object.entries(fm)) {
      if (['layout', 'title', 'date', 'published', 'type', 'tags'].includes(k)) continue;
      out[k] = v;
    }
    if (fm.published === false) out.draft = true;

    let body = rewriteTech(rawBody, f);
    if (f === '2007-07-11-mac-tip-1-setting-two-sound-settings.md') {
      const before = body;
      body = body.replace(
        'src="http://www.youtube.com/embed/xV3f-98XTf4"',
        'src="https://www.youtube-nocookie.com/embed/xV3f-98XTf4" title="Mac Tip 1: Setting two sound settings"',
      );
      if (body === before) problems.push(`${f}: youtube iframe not found`);
    }
    body = upgradeHttps(body);
    writeFileSync(join(OUT, f), `---\n${stringifyFm(out)}---\n${body}`);
  }

  if (problems.length) {
    console.error(problems.join('\n'));
    console.error('Problems found; _posts left in place.');
    process.exit(1);
  }
  rmSync(SRC, { recursive: true, force: true });
  for (const [a, b] of rewrites) console.log(`REWRITE ${a} -> ${b}`);
  console.log(`HTTPS hosts converted: ${[...converted].map(([h, n]) => `${h}(${n})`).join(', ')}`);
  console.log(`Migrated ${files.length} posts; removed _posts/`);
}

if (process.argv.includes('--check')) check();
else migrate();
