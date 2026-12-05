# 0004. Home page lists every post, no pagination

- Status: Accepted
- Date: 2026-12-05

## Context

The home page showed the 10 newest posts with a link to the archive. With ~66 posts, one list is small: 33 KB raw HTML, 8 KB brotli, first paint ~180 ms.

## Decision

`/blog/` lists every published post, newest first, using `PostListItem` in compact mode (type, date, title, short excerpt) (#58). No paginated routes exist; old WordPress `/page/N/` URLs already redirect to `/blog/`. The Archive page stays.

`scripts/check-taxonomy.mjs` fails the build if any published post is missing from the home page.

## Consequences

- The page is long (~15k px desktop, ~18k px mobile). Tightening excerpts/spacing is an open option, not done.
- `content-visibility` was considered and rejected: the performance guidance says not to use it on small, simple pages.
- Revisit pagination only if the post count grows enough to hurt load time.
