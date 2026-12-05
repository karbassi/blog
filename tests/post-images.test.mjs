import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeImage, imageAttributes, SIZES } from '../src/lib/post-images.mjs';

const publicDir = new URL('../public', import.meta.url).pathname;

test('large screenshot: WebP srcset with width descriptors, eager image gets high priority', async () => {
  const src = '/blog/assets/img/posts/2008-03-13/screen1.png';
  const info = await describeImage(publicDir, src);
  assert.equal(info.width, 941);
  assert.equal(info.height, 774);
  const a = imageAttributes(info, src, true);
  assert.equal(a.src, '/blog/assets/img/posts/2008-03-13/screen1.webp');
  assert.match(a.srcSet, /screen1-480w\.webp 480w, .*screen1\.webp 941w$/);
  assert.equal(a.sizes, SIZES);
  assert.equal(a.fetchPriority, 'high');
  assert.equal(a.loading, undefined);
});

test('small image: 1x srcset (never upscaled), later images lazy', async () => {
  const src = '/blog/assets/img/posts/2008-10-27/punch.jpg';
  const a = imageAttributes(await describeImage(publicDir, src), src, false);
  assert.deepEqual([a.width, a.height], [240, 156]);
  assert.equal(a.srcSet, '/blog/assets/img/posts/2008-10-27/punch.webp 1x');
  assert.equal(a.sizes, undefined);
  assert.equal(a.loading, 'lazy');
});

test('missing image fails loudly', async () => {
  await assert.rejects(describeImage(publicDir, '/blog/assets/img/posts/nope.png'), /not found/);
});
