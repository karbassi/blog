# 0013. Quality gates: Lighthouse and Playwright visual check

- Status: Accepted
- Date: 2026-12-05

## Context

Build and URL checks pass even when a page looks broken. Load speed matters: target is 100–200 ms to first paint.

## Decision

Before a front-end change is called done:

- CI: `npm run build` (includes `astro check`), `npm test`, every `scripts/check-*`, `check-urls` (104 legacy URLs), lint workflows.
- **Playwright visual check**, always: screenshots at 390 px dark and 1280 px light of the affected pages, looked at by a person or agent, plus checks for horizontal overflow.
- **Lighthouse** on affected pages (mobile + desktop), and on all pages after larger changes. Run audits one at a time for Performance numbers: running 4 in parallel under mobile CPU throttling produced false 99s from blocking-time noise.

The "External links" CI job (lychee against old posts) is non-blocking: it fails on ~41 dead third-party links in old posts.

## Consequences

Baseline after #59–#65 (live, all 84 pages): Performance 100 (sequential runs), Accessibility 100, SEO 100. Best Practices reads 92–96 only on networks that block `static.cloudflareinsights.com` (the console error is the blocked beacon); real visitors should see 100. Live home page: TTFB ~65 ms, FCP/LCP ~180 ms cold.
