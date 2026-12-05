# 0012. Accessibility baseline

- Status: Accepted
- Date: 2026-12-05

## Context

An audit against Chrome's modern-web-guidance corpus plus axe-core on all pages (390 px dark, 1280 px light) found: no `<h1>` on the home page, no skip link, no current-page marker in the nav, lists losing semantics in Safari, extra region landmarks, decorative arrows read aloud, a keyboard-unreachable scrolling table, entity codes wrapping mid-token on mobile, and headings skipping levels in 5 posts. Contrast passed in both themes.

## Decision

Baseline every page must keep (#60, #63, #64):

- Skip link as the first body element → `<main id="main" tabindex="-1">`.
- `aria-current="page"` on the nav link for the current page, with a non-colour cue (bold, thicker underline).
- Exactly one `<h1>` per page; the home page's is `.visually-hidden` ("All posts").
- Post headings descend in order under the post title.
- `role="list"` on lists styled with `list-style: none` or flex (`.post-list`, `.tag-list`, webmention replies).
- No `aria-label` on plain `<section>`s (avoid needless region landmarks).
- Decorative generated text uses alt text: `content: '\2192\00a0' / '';`.
- Wide tables go in `<div class="table-scroll" tabindex="0" role="region" aria-label="…">`; inline code in table cells doesn't wrap.
- `<meta name="color-scheme" content="light dark">` in the head to avoid a theme flash.
- `text-wrap: pretty` on post body text.

## Consequences

- Lighthouse Accessibility is 100 on all 84 pages.
- New posts with wide tables must use the `.table-scroll` wrapper.
- `.visually-hidden` and `.table-scroll` live in `global.css`; don't remove them.
