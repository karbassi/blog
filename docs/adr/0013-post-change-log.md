# 0013. Post change log

- Status: Accepted
- Date: 2026-12-05

## Context

Old posts get edited after publishing: dead links fixed, typos corrected, notes added. Readers should be able to see that a post changed, when, and roughly what changed. The schema had an `updated` date, but only the JSON feed used it, and nothing recorded what changed.

## Decision

Every edit to a published post adds an entry to a `changes` list in its frontmatter, oldest first:

```yaml
changes:
  - date: 2026-12-05
    note: The Homebrew and Max Howell links now point to Internet Archive copies; both addresses are gone.
```

- One entry per edit session. Maintenance edits like link fixes count. Drafts and edits made before publishing do not.
- Notes are specific: name what changed (which link, by its text or site; which sentence) and why. Not "fixed links" or "updated 3 links". A reader should be able to find the change in the post from the note alone.
- `updated` is derived from the newest entry; don't set it by hand on posts with `changes`.
- The schema rejects entries dated before the post, entries out of order, and empty notes.
- The post page shows the newest entry under the date ("Updated 5 Dec 2026: …", `dt-updated`), with older entries in an "Earlier changes" fold.
- The same date feeds `article:modified_time`, the JSON feed's `date_modified`, the sitemap's `<lastmod>`, and the Markdown copy (an `Updated:` line plus a `## Changes` list).
- Git keeps the exact diff; the note is the summary for readers.

## Consequences

- An edit without a `changes` entry is invisible to readers. Reviewers should check for one on any PR that touches a published post.
- Feed readers that track `date_modified` may resurface edited posts.
- The RSS feed (`feed.xml`) does not carry the modified date; RSS 2.0 has no standard field for it.
