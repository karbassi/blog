# 0004. Publish Markdown copies of posts and llms.txt

- Status: Accepted
- Date: 2026-12-05

## Context

Readers and LLM tools increasingly want clean text instead of HTML. The llms.txt convention (llmstxt.org) gives a site-level index.

## Decision

- Every post also builds to `/blog/<slug>.md`, linked from the HTML with `<link rel="alternate" type="text/markdown">` and a visible "View as Markdown" link (#57).
- `/blog/llms.txt` (index) and `/blog/llms-full.txt` (all posts) are generated at build time (#54).
- `public/_headers` serves `.md` and `llms*.txt` with `charset=utf-8` (#55).
- `scripts/check-llms.mjs` guards the output in CI.
- A root `karbassi.com/llms.txt` lives in the `karbassi.com` repo and points here.

## Consequences

- Speculation rules exclude `*.md` and `*.txt` (0010).
- Original image files stay in the repo even when WebP copies exist, because the Markdown copies reference them (0007).
