# 0001. Astro static site on Cloudflare Workers static assets

- Status: Accepted
- Date: 2026-12-05

## Context

The old blog was Jekyll on GitHub Pages. The refresh needed full control of headers and redirects, legacy URL parity (104 known URLs), feeds, webmentions and fast pages, with no server code to maintain.

## Decision

- Astro, fully static output, `site: 'https://karbassi.com'`, `base: '/blog'`, `trailingSlash: 'always'`, `build.format: 'directory'`.
- Deploy `dist/` to Cloudflare Workers static assets on route `karbassi.com/blog*` (config in `wrangler.jsonc`), via GitHub Actions on merge to `main`.
- Response headers come from `public/_headers`; in-site redirects from `_redirects`.
- Legacy URLs are enforced by `scripts/check-urls.mjs` against `docs/refresh/expected-urls.txt` in CI.

## Consequences

- No runtime code; every feature must work as static HTML/CSS plus small client scripts.
- Cloudflare edge features (Web Analytics auto-injection, Speed Brain) apply on top of our HTML; see 0009.
- Full build history and deviations: `docs/refresh/PLAN.md`, PR #48.
