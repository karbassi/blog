# 0009. Speculation rules: prefetch, not prerender

- Status: Accepted
- Date: 2026-12-05

## Context

Goal: navigation should feel instant. The modern-web-guidance performance guide recommends speculation rules for static sites. Cloudflare Speed Brain is also on for the zone: it sends a `speculation-rules: "/cdn-cgi/speculation"` header with its own `conservative` prefetch of same-origin links.

## Decision

`src/layouts/Base.astro` emits a document rule (#63): **prefetch**, eagerness `moderate` (hover/pointerdown), for `/blog/*`, excluding `*.md`, `*.txt` and `feed.*`. Patterns are built from Astro's `base`.

Prerender was tried and rejected (PR #66, closed):

- Gain was small: hover-then-click to paint went ~72 ms → ~48 ms median locally; no difference on an image-heavy post.
- Cloudflare Web Analytics injects its beacon at the edge for browser requests. We can't make that script wait for `prerenderingchange`, so prerendered-but-unvisited pages may count as page views.

## Consequences

- Clicks already feel near-instant: pages are small, CSS is inlined (0005), and view transitions mask the swap (0010).
- Our rules and Speed Brain's don't conflict; the browser takes the most eager matching rule.
- Revisit prerender if analytics moves to a script we control (then gate it on `document.prerendering`). `src/scripts/webmentions.ts` would also need to wait for activation; #66 has that change.
- No eager prefetch tier: the home page links ~66 posts, so eager prefetch would download dozens of pages.
