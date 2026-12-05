import { getPublishedPosts, toMdPost } from '../lib/posts';
import { llmsTxt } from '../lib/markdown';

export async function GET() {
  const posts = (await getPublishedPosts()).map(toMdPost);
  return new Response(llmsTxt(posts), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
