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
