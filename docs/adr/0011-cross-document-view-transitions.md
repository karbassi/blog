# 0011. Cross-document view transitions in CSS

- Status: Accepted
- Date: 2026-12-05

## Context

The site is a static multi-page app. Page swaps should feel smooth without adding a client-side router.

## Decision

Pure CSS, appended to `src/styles/global.css` (#65):

- `@view-transition { navigation: auto; }` with a 150 ms ease-out crossfade.
- The site header gets `view-transition-name: site-header` with its animation off, so it stays put.
- `prefers-reduced-motion: reduce` sets `navigation: none`.

No Astro `<ClientRouter />`, no JS.

## Consequences

- Chrome/Edge 126+ and Safari 18.2+ animate; Firefox and older browsers navigate normally.
- Works with prefetched pages (0010).
- A post-title morph (list → post) was skipped: it needs unique per-item `view-transition-name`s in templates for little gain.
