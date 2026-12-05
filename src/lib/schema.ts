import { z } from 'astro/zod';

export const postSchema = z
  .object({
    title: z.string().optional(),
    date: z.coerce.date(),
    // Set from `changes` (newest entry); only set by hand for posts without a change log.
    updated: z.coerce.date().optional(),
    // ADR 0013: every edit to a published post adds an entry; newest last.
    changes: z
      .array(z.object({ date: z.coerce.date(), note: z.string().trim().min(1) }))
      .default([]),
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
    data.changes.forEach((c, i) => {
      if (c.date < data.date) {
        ctx.addIssue({ code: 'custom', path: ['changes', i, 'date'], message: 'change is dated before the post' });
      }
      if (i > 0 && c.date < data.changes[i - 1].date) {
        ctx.addIssue({ code: 'custom', path: ['changes', i, 'date'], message: 'changes must be oldest first' });
      }
    });
  })
  .transform((data) => {
    const last = data.changes.at(-1)?.date;
    const updated = [data.updated, last].filter((d): d is Date => !!d).sort((a, b) => +b - +a)[0];
    return { ...data, updated };
  });

export type PostData = z.infer<typeof postSchema>;
