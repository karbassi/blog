# Architecture Decision Records

Decisions about how this blog is built, hosted and served. Repo-only: nothing under `docs/` is built into the site or published.

Format: one file per decision, `NNNN-short-title.md`, with Status, Date, Context, Decision, Consequences. Superseded ADRs stay; the new one says what it replaces.

| # | Decision | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions in `docs/adr/` | Accepted |
| [0002](0002-astro-static-on-cloudflare-workers.md) | Astro static site on Cloudflare Workers static assets | Accepted |
| [0003](0003-canonical-host-karbassi-com-blog.md) | Canonical host is `karbassi.com/blog/` | Accepted |
| [0004](0004-markdown-copies-and-llms-txt.md) | Publish Markdown copies of posts and `llms.txt` | Accepted |
| [0005](0005-single-page-post-index.md) | Home page lists every post, no pagination | Accepted |
| [0006](0006-inline-stylesheet.md) | Inline the stylesheet | Accepted |
| [0007](0007-post-image-pipeline.md) | Post image pipeline: intrinsic sizes, WebP, eager LCP | Accepted |
| [0008](0008-youtube-click-to-load-facade.md) | Click-to-load facade for YouTube embeds | Accepted |
| [0009](0009-frame-deny-headers-no-script-csp.md) | Frame-deny headers; no script CSP yet | Accepted |
| [0010](0010-speculation-rules-prefetch-not-prerender.md) | Speculation rules: prefetch, not prerender | Accepted |
| [0011](0011-cross-document-view-transitions.md) | Cross-document view transitions in CSS | Accepted |
| [0012](0012-accessibility-baseline.md) | Accessibility baseline | Accepted |
| [0013](0013-quality-gates.md) | Quality gates: Lighthouse and Playwright visual check | Accepted |
