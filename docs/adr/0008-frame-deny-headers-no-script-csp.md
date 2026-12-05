# 0008. Frame-deny headers; no script CSP yet

- Status: Accepted
- Date: 2026-12-05

## Context

The modern-web-guidance security guide recommends anti-framing headers for pages that never need embedding. Live responses already had HSTS and `nosniff`. A Lighthouse run reported CSP blocks on a few pages, but nothing in the repo sets a CSP and the live responses had none; the blocks came from the auditing browser, not the site.

## Decision

`public/_headers` adds, for `/blog/*` (#62):

```
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
```

No `script-src` or other CSP directives for now.

## Consequences

- Blog pages can't be framed by any site, including our own.
- A script CSP would need hashes or nonces for the inline speculation rules, the inline module scripts and Cloudflare's edge-injected analytics beacon. Revisit if the site gains user input or third-party scripts.
- Existing `.md` / `llms*.txt` charset header blocks still apply (verified with `curl -sI`).
