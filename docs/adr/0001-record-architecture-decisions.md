# 0001. Record architecture decisions

- Status: Accepted
- Date: 2026-12-05

## Context

The blog was rebuilt and then tuned over several PRs (#48–#65). The reasons behind choices lived in PR bodies, `docs/refresh/PLAN.md` deviations and chat sessions. Future changes need the "why" in one place.

## Decision

Keep ADRs in `docs/adr/`, one Markdown file per decision, numbered `NNNN-short-title.md`. They are repo-only: `docs/` is outside `src/` and `public/`, so Astro never builds or publishes it, and the link checker only scans `dist/`.

`docs/refresh/PLAN.md` stays as the historical build plan and deviation log (D1–D43); ADRs cite it rather than copy it.

## Consequences

- A change that reverses an ADR adds a new ADR marked "Supersedes NNNN" and sets the old one to "Superseded by NNNN".
- Do not move ADRs into `public/` or `src/content/`; that would publish them.
