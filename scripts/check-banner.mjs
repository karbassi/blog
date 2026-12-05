// Old-post note: every post page loads public/old-post.js, and the script appends the right
// note to the date line at fixed dates (the 5-year rule lives only there).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), 'utf8');
const tag = '<script defer src="/blog/old-post.js"></script>';

let checked = 0;
for (const d of readdirSync(dist, { withFileTypes: true })) {
  const p = `${d.name}/index.html`;
  if (!d.isDirectory() || !existsSync(new URL(p, dist))) continue;
  const page = read(p);
  if (!/class="dt-published" datetime="[^"]+"/.test(page)) continue;
  checked++;
  const head = page.slice(0, page.indexOf('</head>'));
  assert.ok(head.includes(tag), `old-post.js tag missing from <head> in dist/${p}`);
  assert.match(page, /<p class="post-meta">\s*<a class="u-url"[^>]*>\s*<time class="dt-published"/, `date line markup changed in dist/${p}`);
}
assert.ok(checked > 0, 'no post pages checked');

const js = read('old-post.js');
assert.ok(js.length < 1024, `old-post.js is ${js.length} bytes; keep it under 1 KB`);
const run = (date, now) => {
  const appended = [];
  const meta = { append: (el) => appended.push(el) };
  const time = date && { dateTime: date, closest: (s) => (s === '.post-meta' ? meta : null) };
  const document = {
    querySelector: (s) => (s === '.h-entry .post-meta time.dt-published' ? time : null),
    createElement: (t) => ({ tag: t }),
  };
  class FakeDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
  }
  vm.runInNewContext(js, { Date: FakeDate, document });
  return appended;
};
// [post date (null = not a post page), now, expected note or null]
const cases = [
  ['2007-10-08T00:00:00.000Z', '2026-12-04T00:00:00Z', '19 years old, may be outdated'],
  ['2007-10-08T00:00:00.000Z', '2026-10-07T00:00:00Z', '18 years old, may be outdated'],
  ['2021-12-04T00:00:00.000Z', '2026-12-04T00:00:00Z', '5 years old, may be outdated'],
  ['2021-12-05T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
  ['2026-12-01T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
  [null, '2026-12-04T00:00:00Z', null],
];
for (const [date, now, text] of cases) {
  const out = run(date, now);
  if (!text) {
    assert.equal(out.length, 0, `no note expected for ${date} at ${now}`);
    continue;
  }
  assert.equal(out.length, 1, `one note expected for ${date} at ${now}`);
  assert.equal(out[0].tag, 'span');
  assert.equal(out[0].className, 'old-post');
  assert.equal(out[0].textContent, text, `text wrong for ${date} at ${now}`);
  assert.match(out[0].title, /Links, tools and advice may be out of date\./, `title missing for ${date}`);
}

console.log(`check-banner: ok (${checked} posts, ${cases.length} script cases, old-post.js ${js.length} bytes)`);
