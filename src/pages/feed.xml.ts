import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { render } from 'astro:content';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { loadRenderers } from 'astro:container';
import { getContainerRenderer as getMdxContainerRenderer } from '@astrojs/mdx';
import { excerptOf, getPublishedPosts, postUrl, titleOf } from '../lib/posts';

const ORIGIN = 'https://karbassi.com';

function absolutize(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(
    /(\s(?:src|href|poster|data-src)=)(["'])\/(?!\/)([^"']*)\2/gi,
    (_m, attr: string, q: string, rest: string) => `${attr}${q}${ORIGIN}/${rest}${q}`,
  );
}

export async function GET(context: APIContext) {
  const posts = await getPublishedPosts();
  const renderers = await loadRenderers([getMdxContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const items = [];
  for (const entry of posts) {
    const { Content } = await render(entry);
    const html = absolutize(await container.renderToString(Content));
    const url = new URL(postUrl(entry), ORIGIN).href;
    const isLink = entry.data.type === 'link' && entry.data.link_url;
    items.push({
      title: titleOf(entry),
      link: isLink ? entry.data.link_url! : url,
      pubDate: entry.data.date,
      description: excerptOf(entry),
      content: html,
      categories: entry.data.tags,
      customData: `<guid isPermaLink="true">${url}</guid>`,
    });
  }
  return rss({
    title: 'Mind Mining Medium',
    description: 'Notes, links and articles by Ali Karbassi.',
    site: new URL(import.meta.env.BASE_URL.replace(/\/*$/, '/'), context.site ?? ORIGIN).href,
    trailingSlash: true,
    items,
    customData: '<language>en-us</language>',
    stylesheet: false,
  });
}
