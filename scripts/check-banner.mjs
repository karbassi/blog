import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const dist = new URL('../dist/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), 'utf8');
const banner = /<aside[^>]*class="old-post-banner"/;

const old = 'javascript-ucfirst/index.html';
assert.ok(existsSync(new URL(old, dist)), `missing dist/${old}`);
const html = read(old);
assert.match(html, banner, 'banner missing from old post');
assert.match(html, /This post is from 2007, more than 5 years ago\./, 'banner text/year wrong');

// isOld rule unit check: must mirror src/lib/posts.ts (5 years, UTC).
const src = readFileSync(new URL('../src/lib/posts.ts', import.meta.url), 'utf8');
const m = src.match(/setUTCFullYear\(cutoff\.getUTCFullYear\(\) - (\d+)\)/);
assert.ok(m, 'could not find cutoff rule in src/lib/posts.ts');
const years = Number(m[1]);
assert.equal(years, 5, `isOld uses ${years} years, expected 5`);
const isOld = (date, now = new Date()) => {
  const c = new Date(now);
  c.setUTCFullYear(c.getUTCFullYear() - years);
  return date < c;
};
assert.equal(isOld(new Date()), false, 'today must not be old');
assert.equal(isOld(new Date('2007-10-08')), true, '2007-10-08 must be old');

// Every built post page: banner presence must match its date.
let checked = 0;
for (const d of readdirSync(dist, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const p = `${d.name}/index.html`;
  if (!existsSync(new URL(p, dist))) continue;
  const page = read(p);
  const t = page.match(/class="dt-published" datetime="([^"]+)"/);
  if (!t) continue;
  checked++;
  assert.equal(banner.test(page), isOld(new Date(t[1])), `banner mismatch in dist/${p}`);
}
assert.ok(checked > 0, 'no post pages checked');

console.log(`check-banner: ok (${checked} posts)`);
