import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://karbassi.com',
  base: '/blog',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [mdx(), sitemap()],

  // --- markdown: owned by T6 (Shiki dual themes); leave empty until then ---
  markdown: {},
});
