// Old-post banner: every post page loads public/old-post.js with its date, and the script
// inserts the right banner at fixed dates (the 5-year rule lives only there).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), 'utf8');

let checked = 0;
for (const d of readdirSync(dist, { withFileTypes: true })) {
  const p = `${d.name}/index.html`;
  if (!d.isDirectory() || !existsSync(new URL(p, dist))) continue;
  const page = read(p);
  const t = page.match(/class="dt-published" datetime="([^"]+)"/);
  if (!t) continue;
  checked++;
  assert.ok(page.includes(`<script src="/blog/old-post.js" data-date="${t[1]}"></script>`), `old-post.js tag missing or wrong in dist/${p}`);
}
assert.ok(checked > 0, 'no post pages checked');

const js = read('old-post.js');
assert.ok(js.length < 1024, `old-post.js is ${js.length} bytes; keep it under 1 KB`);
const run = (date, now) => {
  const inserted = [];
  const script = { dataset: { date }, before: (el) => inserted.push(el) };
  const document = {
    currentScript: script,
    createElement: (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
  };
  class FakeDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
  }
  vm.runInNewContext(js, { Date: FakeDate, document });
  return inserted;
};
// [post date, now, expected text or null for no banner]
const cases = [
  ['2007-10-08T00:00:00.000Z', '2026-12-04T00:00:00Z', 'This post is from 2007, 19 years ago. Links, tools and advice may be out of date.'],
  ['2007-10-08T00:00:00.000Z', '2026-10-07T00:00:00Z', 'This post is from 2007, 18 years ago.'],
  ['2021-12-04T00:00:00.000Z', '2026-12-04T00:00:00Z', 'This post is from 2021, 5 years ago.'],
  ['2021-12-05T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
  ['2026-12-01T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
];
for (const [date, now, text] of cases) {
  const out = run(date, now);
  if (!text) {
    assert.equal(out.length, 0, `no banner expected for ${date} at ${now}`);
    continue;
  }
  assert.equal(out.length, 1, `one banner expected for ${date} at ${now}`);
  const [el] = out;
  assert.equal(el.tag, 'aside');
  assert.equal(el.className, 'old-post-banner');
  assert.equal(el.attrs.role, 'note');
  assert.ok(el.textContent.startsWith(text), `text wrong for ${date} at ${now}: ${el.textContent}`);
}

console.log(`check-banner: ok (${checked} posts, ${cases.length} script cases, old-post.js ${js.length} bytes)`);
