import { getCollection, type CollectionEntry } from 'astro:content';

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

export function isOld(entry: Post, now: Date = new Date()): boolean {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
  return entry.data.date < cutoff;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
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
