import type { APIContext } from 'astro';
import { getPublishedPosts, slugOf, toMdPost, type Post } from '../lib/posts';
import { postMarkdown } from '../lib/markdown';

export async function getStaticPaths() {
  const posts = await getPublishedPosts();
  return posts.map((entry) => ({ params: { slug: slugOf(entry) }, props: { entry } }));
}

export function GET({ props }: APIContext<{ entry: Post }>) {
  return new Response(postMarkdown(toMdPost(props.entry)), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
