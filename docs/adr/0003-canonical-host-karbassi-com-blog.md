# 0003. Canonical host is karbassi.com/blog/

- Status: Accepted
- Date: 2026-12-05

## Context

The blog had lived at `ali.codes/blog`, `www.ali.codes/blog` (GitHub Pages, `karbassi.github.io` repo), `tech.karbassi.com` and `blog.karbassi.com`. The plan first targeted `ali.codes`; the owner chose `karbassi.com` instead.

## Decision

- Canonical: `https://karbassi.com/blog/`. Every page's `<link rel="canonical">`, feeds and sitemap use it.
- `ali.codes` and `www.ali.codes` `/blog*`: one Cloudflare Single Redirect (ordered first) to `https://karbassi.com` + same path, 301, query kept. One hop.
- `tech.` and `blog.karbassi.com`: Bulk Redirects. `karbassi.com/blog/archives/*` → `/blog/`.
- No catch-all redirect on `karbassi.com/blog`, to avoid loops.

## Consequences

- `karbassi.com/` itself is a separate repo (GitHub Pages); root files like `/favicon.ico` and `/llms.txt` live there.
- Whole-site `ali.codes` / `alikarbassi.com` moves and the homepage merge are out of scope for this repo.
- Rollback: delete the `ali.codes` redirect, then remove the Workers route.
- Details: `docs/refresh/PLAN.md` step 3, `docs/refresh/cloudflare-redirects.md`.
