import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), 'utf8');
const aside = /<aside[^>]*class="old-post-banner"[^>]*>/;
const script = /<script src="\/blog\/old-post\.js"><\/script>/;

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

// Build output: every post page carries the banner (with its date) plus the script.
// The build-time `hidden` state is the no-JS fallback and must match isOld().
const old = 'javascript-ucfirst/index.html';
assert.ok(existsSync(new URL(old, dist)), `missing dist/${old}`);
assert.ok(existsSync(new URL('old-post.js', dist)), 'missing dist/old-post.js');
let checked = 0;
for (const d of readdirSync(dist, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const p = `${d.name}/index.html`;
  if (!existsSync(new URL(p, dist))) continue;
  const page = read(p);
  const t = page.match(/class="dt-published" datetime="([^"]+)"/);
  if (!t) continue;
  checked++;
  const tag = page.match(aside);
  assert.ok(tag, `banner missing in dist/${p}`);
  assert.ok(tag[0].includes(`data-date="${t[1]}"`), `banner data-date mismatch in dist/${p}`);
  assert.equal(!/\shidden[\s>=]/.test(tag[0]), isOld(new Date(t[1])), `banner fallback visibility mismatch in dist/${p}`);
  assert.match(page, script, `old-post.js missing in dist/${p}`);
}
assert.ok(checked > 0, 'no post pages checked');
assert.match(read(old), /This post is from 2007, more than 5 years ago\./, 'fallback text/year wrong');

// Script behavior at fixed "now" dates.
const js = readFileSync(new URL('old-post.js', dist), 'utf8');
const run = (date, now) => {
  const el = { dataset: { date }, hidden: true, textContent: 'fallback' };
  class FakeDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
  }
  vm.runInNewContext(js, { Date: FakeDate, document: { currentScript: { previousElementSibling: el } } });
  return el;
};
const cases = [
  ['2007-10-08T00:00:00.000Z', '2026-12-04T00:00:00Z', false, 'This post is from 2007, 19 years ago.'],
  ['2007-10-08T00:00:00.000Z', '2026-10-07T00:00:00Z', false, 'This post is from 2007, 18 years ago.'],
  ['2021-12-05T00:00:00.000Z', '2026-12-04T00:00:00Z', true, null],
  ['2021-12-04T00:00:00.000Z', '2026-12-04T00:00:00Z', false, 'This post is from 2021, 5 years ago.'],
  ['2026-12-01T00:00:00.000Z', '2026-12-04T00:00:00Z', true, null],
];
for (const [date, now, hidden, text] of cases) {
  const el = run(date, now);
  assert.equal(el.hidden, hidden, `hidden wrong for ${date} at ${now}`);
  if (text) assert.ok(el.textContent.startsWith(text), `text wrong for ${date} at ${now}: ${el.textContent}`);
  else assert.equal(el.textContent, 'fallback', `text should be untouched for ${date}`);
}
assert.ok(js.length < 1024, `old-post.js is ${js.length} bytes; keep it under 1 KB`);

console.log(`check-banner: ok (${checked} posts, ${cases.length} script cases, old-post.js ${js.length} bytes)`);
