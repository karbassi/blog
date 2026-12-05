# Authoring

## Where posts live

Posts are Markdown or MDX files in `src/content/posts/`. The filename sets the URL: `YYYY-MM-DD-slug.md` becomes `/blog/slug/`. The date prefix is stripped, so slugs must be unique across all dates.

A post with images or other assets can be a folder: `YYYY-MM-DD-slug/index.md` (URL `/blog/slug/`), with the images beside it and referenced relatively (`![alt](./photo.jpg)`).

The `date` in front matter is what the site displays and sorts by. The filename date is just for organization.

## Front matter

Defined in `src/lib/schema.ts`. Invalid front matter fails the build.

- `title` (string): required unless `type: note`.
- `date` (date): required, e.g. `2026-12-01`.
- `updated` (date): optional, last-edit date.
- `type`: `article` (default), `note` or `link`.
- `link_url` (URL): required when `type: link`.
- `tags` (list of strings): default `[]`.
- `draft` (boolean): default `false`. See Drafts.
- `description` (string): optional, used for meta tags and feeds.
- `bluesky`, `mastodon` (URLs): optional, link to the syndicated copy.
- `legacy` (boolean): default `false`, marks old imported posts.

Article:

```yaml
---
title: Why I like small tools
date: 2026-12-01
tags: [web, tips]
description: A short argument for small tools.
---
```

Note (no title):

```yaml
---
date: 2026-12-01
type: note
tags: [web]
---
```

Link (`link_url` required):

```yaml
---
title: A great article
date: 2026-12-01
type: link
link_url: https://example.com/great-article
tags: [web]
---
```

## Tags

Tags come from a fixed vocabulary: `mac`, `linux`, `windows`, `javascript`, `jquery`, `bash`, `git`, `web`, `css`, `ruby`, `apps`, `facebook`, `google`, `tips`, `humor`. Recovered personal posts under `personal/` may also use `personal`.

Use 1 to 3 tags per post. `scripts/check-taxonomy.mjs` fails on any other tag. To add a new tag, add it to the vocabulary in `scripts/check-taxonomy.mjs`.

## Drafts

Set `draft: true`. Drafts show in `npm run dev` but are never built for production: no page, feed, sitemap or tag entries. `node scripts/check-drafts.mjs` (run after `npm run build`) fails if any draft leaks into `dist/`. Remove the line, or set it to `false`, to publish.

## Rich pages

Three options, from least to most separate from the site.

1. MDX plus a component. Name the file `.mdx`, import a component and use it as a tag. The post keeps the normal layout, feed entry and tags. Example: `src/content/posts/2026-12-01-interactive-example.mdx` using `src/components/demo/Counter.astro`. Put a plain `<script>` in the component. Astro bundles it once and it runs for every instance, so use a custom element or `querySelectorAll` to support several instances on one page.
2. An `.astro` page in `src/pages/`. Full control over markup, outside the content collection (no feed or tag entry). `src/pages/foo.astro` is served at `/blog/foo/`.
3. A raw HTML file in `public/`. Copied as-is, served at `/blog/<path>`. For example `public/posts/2009-12-17/flatten-qunit.html` is at `/blog/posts/2009-12-17/flatten-qunit`. Workers serve `/x.html` at `/x`, so link extensionless (as the QUnit pages in `public/posts/` do). Old `.html` URLs can be redirected in `public/_redirects`.

## Preview and publish

- Preview: `npm run dev`, then open `http://localhost:4321/blog/`.
- Check before pushing: `npm run build`, then `node scripts/check-drafts.mjs`.
- Publish: push to `main`. Once the deploy workflow (`.github/workflows/deploy.yml`) is in place, that builds and deploys the site.
