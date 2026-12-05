# 0005. Inline the stylesheet

- Status: Accepted
- Date: 2026-12-05

## Context

Lighthouse flagged the single ~2.7 KB `/_astro/Base.*.css` as render-blocking on every page (~150 ms estimated) and as delaying LCP discovery.

## Decision

Set `build.inlineStylesheets: 'always'` in `astro.config.mjs` (#59). No external stylesheet is emitted for site pages.

## Consequences

- One fewer request on every page; mobile FCP/LCP on the home page went 0.8 s → 0.6 s in local Lighthouse.
- CSS is re-downloaded with each page instead of cached. Acceptable while the stylesheet stays a few KB; revisit if it grows past ~10–15 KB.
- The two legacy QUnit demo pages still load `qunit.css` from jsDelivr; left as is.
