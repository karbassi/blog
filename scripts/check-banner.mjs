// Old-post banner: every post page carries the empty banner + script, and
// public/old-post.js shows the right text at fixed dates (the 5-year rule lives only there).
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
  const banner = `<aside class="old-post-banner" role="note" data-date="${t[1]}" hidden></aside><script src="/blog/old-post.js"></script>`;
  assert.ok(page.includes(banner), `banner + script missing or wrong in dist/${p}`);
}
assert.ok(checked > 0, 'no post pages checked');

const js = read('old-post.js');
assert.ok(js.length < 1024, `old-post.js is ${js.length} bytes; keep it under 1 KB`);
const run = (date, now) => {
  const el = { dataset: { date }, hidden: true, textContent: '' };
  class FakeDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
  }
  vm.runInNewContext(js, { Date: FakeDate, document: { currentScript: { previousElementSibling: el } } });
  return el;
};
// [post date, now, expected text or null for hidden]
const cases = [
  ['2007-10-08T00:00:00.000Z', '2026-12-04T00:00:00Z', 'This post is from 2007, 19 years ago. Links, tools and advice may be out of date.'],
  ['2007-10-08T00:00:00.000Z', '2026-10-07T00:00:00Z', 'This post is from 2007, 18 years ago.'],
  ['2021-12-04T00:00:00.000Z', '2026-12-04T00:00:00Z', 'This post is from 2021, 5 years ago.'],
  ['2021-12-05T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
  ['2026-12-01T00:00:00.000Z', '2026-12-04T00:00:00Z', null],
];
for (const [date, now, text] of cases) {
  const el = run(date, now);
  assert.equal(el.hidden, !text, `hidden wrong for ${date} at ${now}`);
  if (text) assert.ok(el.textContent.startsWith(text), `text wrong for ${date} at ${now}: ${el.textContent}`);
}

console.log(`check-banner: ok (${checked} posts, ${cases.length} script cases, old-post.js ${js.length} bytes)`);
