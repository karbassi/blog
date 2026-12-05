import { z } from 'astro/zod';

export const postSchema = z
  .object({
    title: z.string().optional(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    type: z.enum(['article', 'note', 'link']).default('article'),
    link_url: z.url().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    description: z.string().optional(),
    bluesky: z.url().optional(),
    mastodon: z.url().optional(),
    legacy: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'link' && !data.link_url) {
      ctx.addIssue({
        code: 'custom',
        path: ['link_url'],
        message: 'link_url is required when type is "link"',
      });
    }
    if (data.type !== 'note' && !data.title) {
      ctx.addIssue({
        code: 'custom',
        path: ['title'],
        message: 'title is required unless type is "note"',
      });
    }
  });

export type PostData = z.infer<typeof postSchema>;
