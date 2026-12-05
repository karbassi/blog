// ADR 0013: sitemap <lastmod> for posts with a change log. Runs in astro.config,
// before content collections exist, so it reads frontmatter directly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

const POSTS = 'src/content/posts';

function slugFrom(path) {
  const parts = path.split('/');
  const file = parts.pop().replace(/\.(md|mdx)$/, '');
  const raw = file === 'index' ? parts.pop() : file;
  return raw.replace(/^\d{4}-\d{2}-\d{2}-/, '');
}

/** Map of post slug → newest change or `updated` date (ISO string). */
export function postLastmod(dir = POSTS) {
  const out = new Map();
  for (const rel of readdirSync(dir, { recursive: true })) {
    if (!/\.(md|mdx)$/.test(rel) || rel.startsWith('personal/')) continue;
    const src = readFileSync(join(dir, rel), 'utf8');
    const fm = src.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) continue;
    const data = parse(fm[1]) ?? {};
    const dates = [data.updated, ...(data.changes ?? []).map((c) => c.date)]
      .filter(Boolean)
      .map((d) => new Date(d));
    if (dates.length) out.set(slugFrom(rel), new Date(Math.max(...dates)).toISOString());
  }
  return out;
}

/** @astrojs/sitemap `serialize` hook. */
export function lastmodSerializer(base = '/blog') {
  const map = postLastmod();
  return (item) => {
    const m = new URL(item.url).pathname.match(new RegExp(`^${base}/([^/]+)/$`));
    const lastmod = m && map.get(m[1]);
    return lastmod ? { ...item, lastmod } : item;
  };
}
