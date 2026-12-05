import { getCollection, type CollectionEntry } from 'astro:content';
import { ORIGIN, type MdPost } from './markdown';

export type Post = CollectionEntry<'posts'>;

export function slugOf(entry: Post): string {
  const path = (entry.filePath ?? entry.id).replace(/\\/g, '/');
  const parts = path.split('/');
  const file = parts.pop() ?? '';
  const base = file.replace(/\.(md|mdx)$/, '');
  const raw = base === 'index' ? (parts.pop() ?? base) : base;
  return raw.replace(/^\d{4}-\d{2}-\d{2}-/, '');
}

export async function getPublishedPosts(): Promise<Post[]> {
  const everything = await getCollection('posts');
  const seen = new Map<string, string>();
  for (const entry of everything) {
    const slug = slugOf(entry);
    const prev = seen.get(slug);
    if (prev) {
      throw new Error(`Duplicate post slug "${slug}": ${prev} and ${entry.id}`);
    }
    seen.set(slug, entry.id);
  }
  const all = everything.filter(({ data }) => !import.meta.env.PROD || !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function postUrl(entry: Post): string {
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/${slugOf(entry)}/`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function excerptOf(entry: Post, max = 200): string {
  if (entry.data.description) return entry.data.description;
  const paras = (entry.body ?? '').split(/\n\s*\n/).map((p) => p.trim());
  const skip = /^(#|```|~~~|import\s|export\s|<|!\[|\[!\[)/;
  const refDef = /^\[[^\]]+\]:\s*\S/;
  const quoteOrList = /^(>|[-*+]\s|\d+\.\s)/;
  const clean = (s: string) =>
    s
      .replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, '')
      .replace(/\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g, '$1')
      .replace(/\[([^\]]+)\]/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2')
      .replace(/(?<![\w*])([*_])(?=\S)([^*_\n]+?)(?<=\S)\1(?![\w*])/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  const ok = (p: string) => p && !skip.test(p) && !refDef.test(p);
  const prose = paras.find((p) => ok(p) && !quoteOrList.test(p));
  const fallback = () =>
    paras
      .filter((p) => ok(p) && quoteOrList.test(p))
      .map((p) =>
        clean(
          p
            .split('\n')
            .map((l) => l.replace(/^\s*(>\s?)*([-*+]\s+|\d+\.\s+)?/, ''))
            .join(' '),
        ),
      )
      .find(Boolean);
  const text = clean(prose ?? '') || fallback() || '';
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

export function titleOf(entry: Post): string {
  if (entry.data.title) return entry.data.title;
  const text = excerptOf(entry, 200).slice(0, 60).trim();
  return text || slugOf(entry);
}

export function toMdPost(entry: Post): MdPost {
  const { data } = entry;
  return {
    title: titleOf(entry),
    slug: slugOf(entry),
    url: new URL(postUrl(entry), ORIGIN).href,
    date: data.date,
    updated: data.updated,
    changes: data.changes,
    type: data.type,
    linkUrl: data.link_url,
    tags: data.tags,
    body: entry.body ?? '',
  };
}
