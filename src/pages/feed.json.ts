import type { APIContext } from 'astro';
import { render } from 'astro:content';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { loadRenderers } from 'astro:container';
import { getContainerRenderer as getMdxContainerRenderer } from '@astrojs/mdx';
import { excerptOf, getPublishedPosts, postUrl, slugOf, type Post } from '../lib/posts';

const ORIGIN = 'https://karbassi.com';

function absolutize(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(
    /(\s(?:src|href|poster|data-src)=)(["'])\/(?!\/)([^"']*)\2/gi,
    (_m, attr: string, q: string, rest: string) => `${attr}${q}${ORIGIN}/${rest}${q}`,
  );
}

function titleOf(entry: Post): string {
  if (entry.data.title) return entry.data.title;
  const text = excerptOf(entry, 200).slice(0, 60).trim();
  return text || slugOf(entry);
}

export async function GET(_context: APIContext) {
  const posts = await getPublishedPosts();
  const renderers = await loadRenderers([getMdxContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const items = [];
  for (const entry of posts) {
    const { Content } = await render(entry);
    const html = absolutize(await container.renderToString(Content));
    const url = new URL(postUrl(entry), ORIGIN).href;
    const item: Record<string, unknown> = {
      id: url,
      url,
      title: titleOf(entry),
      content_html: html,
      date_published: entry.data.date.toISOString(),
      tags: entry.data.tags,
    };
    if (entry.data.type === 'link' && entry.data.link_url) item.external_url = entry.data.link_url;
    if (entry.data.updated) item.date_modified = entry.data.updated.toISOString();
    items.push(item);
  }
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'Mind Mining Medium',
    home_page_url: `${ORIGIN}/blog/`,
    feed_url: `${ORIGIN}/blog/feed.json`,
    language: 'en-US',
    authors: [{ name: 'Ali Karbassi', url: `${ORIGIN}/` }],
    items,
  };
  return new Response(JSON.stringify(feed, null, 2), {
    headers: { 'Content-Type': 'application/feed+json; charset=utf-8' },
  });
}
