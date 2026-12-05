# 0006. Post image pipeline: intrinsic sizes, WebP, eager LCP

- Status: Accepted
- Date: 2026-12-05

## Context

Lighthouse found 14 old posts with unsized images (layout shift), oversized PNG/JPEG delivery, low-res images upscaled on mobile, and slow image LCP. All images are local (`/blog/assets/img/`). The Passage post had a broken image ref (#56).

## Decision

A small HAST plugin, `src/lib/post-images.mjs`, registered through Astro 7's default Markdown processor (`@astrojs/markdown-satteri`, `markdown.processor: satteri({ hastPlugins: [postImages()] })`) (#61). The standard `rehypePlugins` option fails on Astro 7 without another processor package. For every post image it:

- adds `width`/`height` from the file;
- adds a WebP `srcset`: width-based with `sizes` for large screenshots, `1x` for small images so they render at natural size and are never upscaled;
- loads the first 2 images eagerly with `fetchpriority=high`, the rest `loading=lazy`; `decoding=async` on all;
- fails the build if an image file is missing.

WebP files (natural size, plus 480/680/800w for large screenshots) are pre-generated and committed. A WebP is kept only if ≥10% smaller than the original. Originals stay.

## Consequences

- New images need WebP copies generated; the generator script is not committed (gap to close if images are added often).
- Feed `srcset` URLs stay root-relative (the feed absolutizer rewrites only `src`/`href`); `src` is absolute, so readers still get the image.
- Low-res images are not made sharper, only shown honestly at natural size.
- Test: `tests/post-images.test.mjs`.
