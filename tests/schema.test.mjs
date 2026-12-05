import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postSchema } from '../src/lib/schema.ts';

test('link without link_url fails', () => {
  const r = postSchema.safeParse({ title: 'A link', date: '2026-01-01', type: 'link' });
  assert.equal(r.success, false);
  assert.ok(r.error.issues.some((i) => i.path.includes('link_url')));
});

test('note without title passes', () => {
  const r = postSchema.safeParse({ date: '2026-01-01', type: 'note' });
  assert.equal(r.success, true);
});

test('article without title fails', () => {
  const r = postSchema.safeParse({ date: '2026-01-01' });
  assert.equal(r.success, false);
  assert.ok(r.error.issues.some((i) => i.path.includes('title')));
});

test('valid link passes', () => {
  const r = postSchema.safeParse({
    title: 'A link',
    date: '2026-01-01',
    type: 'link',
    link_url: 'https://example.com/x',
  });
  assert.equal(r.success, true);
  assert.deepEqual(r.data.tags, []);
  assert.equal(r.data.draft, false);
});

test('changes set updated to the newest entry', () => {
  const r = postSchema.safeParse({
    title: 'A',
    date: '2008-01-01',
    changes: [
      { date: '2020-05-01', note: 'Fixed a typo.' },
      { date: '2026-12-05', note: 'Replaced dead links.' },
    ],
  });
  assert.equal(r.success, true);
  assert.equal(r.data.updated.toISOString().slice(0, 10), '2026-12-05');
});

test('change dated before the post fails', () => {
  const r = postSchema.safeParse({ title: 'A', date: '2008-01-01', changes: [{ date: '2007-01-01', note: 'x' }] });
  assert.equal(r.success, false);
});

test('changes out of order fail', () => {
  const r = postSchema.safeParse({
    title: 'A',
    date: '2008-01-01',
    changes: [
      { date: '2026-01-01', note: 'b' },
      { date: '2020-01-01', note: 'a' },
    ],
  });
  assert.equal(r.success, false);
});

test('empty change note fails', () => {
  const r = postSchema.safeParse({ title: 'A', date: '2008-01-01', changes: [{ date: '2026-01-01', note: ' ' }] });
  assert.equal(r.success, false);
});
