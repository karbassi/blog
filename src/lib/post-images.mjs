// Sätteri hast plugin for legacy post images served from public/ (src="/blog/assets/img/...").
// Astro only optimizes images imported from src/, so these get the same treatment by hand:
// - intrinsic width/height from the original file (no layout shift)
// - WebP siblings when present (name.webp, name-<w>w.webp) via srcset/sizes
// - images without smaller variants get a "1x" srcset: shown at natural size, never upscaled
// - first two images load eagerly with fetchpriority=high (one is likely the LCP); the rest lazy
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { imageMetadata } from 'astro/assets/utils';

const PREFIX = '/blog/assets/img/';
// Content column: min(100vw - 2rem body padding, 68ch ≈ 770px at the desktop type size).
export const SIZES = '(min-width: 802px) 770px, calc(100vw - 2rem)';

// Leading images that skip lazy-loading (the LCP is one of these on every post with images).
const EAGER = 2;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Width/height and WebP siblings for a /blog/... image URL, read from publicDir. */
export async function describeImage(publicDir, src) {
  const file = path.join(publicDir, src.slice('/blog/'.length));
  if (!existsSync(file)) throw new Error(`post-images: ${src} not found in public/`);
  const { width, height } = await imageMetadata(readFileSync(file), src);
  const base = path.basename(file).replace(/\.[^.]+$/, '');
  const dir = path.posix.dirname(src);
  const siblings = readdirSync(path.dirname(file));
  const re = new RegExp(`^${escape(base)}-(\\d+)w\\.webp$`);
  const variants = siblings
    .map((f) => re.exec(f))
    .filter(Boolean)
    .map((m) => ({ url: `${dir}/${m[0]}`, w: Number(m[1]) }))
    .sort((a, b) => a.w - b.w);
  const webp = siblings.includes(`${base}.webp`) ? `${dir}/${base}.webp` : null;
  return { width, height, webp, variants };
}

/** Attributes to set on an <img> given its description and whether it should load eagerly. */
export function imageAttributes({ width, height, webp, variants }, src, eager) {
  const full = webp ?? src;
  const attrs = {
    src: full,
    width,
    height,
    srcSet: variants.length ? [...variants.map((v) => `${v.url} ${v.w}w`), `${full} ${width}w`].join(', ') : `${full} 1x`,
  };
  if (variants.length) attrs.sizes = SIZES;
  if (eager) attrs.fetchPriority = 'high';
  else attrs.loading = 'lazy';
  attrs.decoding = 'async';
  return attrs;
}

export function postImages({ publicDir = path.resolve('public') } = {}) {
  const cache = new Map();
  const describe = (src) => {
    if (!cache.has(src)) cache.set(src, describeImage(publicDir, src));
    return cache.get(src);
  };
  // Factory: fresh image count per document.
  return () => {
    let seen = 0;
    return {
      name: 'post-images',
      element: {
        filter: ['img'],
        async visit(node, ctx) {
          const src = typeof node.properties?.src === 'string' ? node.properties.src : '';
          if (!src.startsWith(PREFIX)) return;
          const eager = seen++ < EAGER;
          const attrs = imageAttributes(await describe(src), src, eager);
          for (const [k, v] of Object.entries(attrs)) {
            if ((k === 'width' || k === 'height') && node.properties?.[k] != null) continue;
            ctx.setProperty(node, k, v);
          }
        },
      },
    };
  };
}
