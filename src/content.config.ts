import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { postSchema } from './lib/schema';

const posts = defineCollection({
  // D32: personal/ is a drafts quarantine; excluded from prod so draft images never get bundled.
  loader: glob({
    pattern: ['**/*.{md,mdx}', ...(import.meta.env.PROD ? ['!personal/**'] : [])],
    base: './src/content/posts',
  }),
  schema: postSchema,
});

export const collections = { posts };
