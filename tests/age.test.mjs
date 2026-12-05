import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { yearsSince } from '../src/lib/age.ts';

const js = readFileSync(new URL('../public/old-post.js', import.meta.url), 'utf8');

// Run public/old-post.js against a fake post page; returns the appended suffix text or null.
function suffix(date, now) {
  const appended = [];
  const meta = { append: (el) => appended.push(el) };
  const time = date && { dateTime: date, closest: (s) => (s === '.post-meta' ? meta : null) };
  const document = {
    querySelector: (s) => (s === '.h-entry .post-meta time.dt-published' ? time : null),
    createElement: () => ({}),
  };
  class FakeDate extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
  }
  vm.runInNewContext(js, { Date: FakeDate, Intl, document });
  assert.ok(appended.length <= 1);
  if (appended.length) assert.equal(appended[0].className, 'post-age');
  return appended[0]?.textContent ?? null;
}

const NOW = '2026-12-04T00:00:00Z';

test('suffix text', () => {
  assert.equal(suffix('2007-10-08T00:00:00.000Z', NOW), '(19 years ago)');
  assert.equal(suffix('2007-10-08T00:00:00.000Z', '2026-10-07T00:00:00Z'), '(18 years ago)');
  assert.equal(suffix('2021-12-04T00:00:00.000Z', NOW), '(5 years ago)');
  assert.equal(suffix('2025-12-04T00:00:00.000Z', NOW), '(1 year ago)');
});

test('no suffix under a year or off post pages', () => {
  assert.equal(suffix('2025-12-05T00:00:00.000Z', NOW), null);
  assert.equal(suffix('2026-12-01T00:00:00.000Z', NOW), null);
  assert.equal(suffix(null, NOW), null);
});

test('yearsSince matches old-post.js', () => {
  const now = new Date(NOW);
  for (const d of ['2007-10-08', '2021-12-04', '2021-12-05', '2024-02-29', '2025-12-04', '2026-01-01']) {
    const y = yearsSince(new Date(d), now);
    const s = suffix(`${d}T00:00:00.000Z`, NOW);
    assert.equal(s, y >= 1 ? `(${y} year${y === 1 ? '' : 's'} ago)` : null, d);
  }
  assert.equal(yearsSince(new Date('2021-12-04'), now), 5);
  assert.equal(yearsSince(new Date('2021-12-05'), now), 4);
});
