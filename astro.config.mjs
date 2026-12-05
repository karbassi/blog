import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://karbassi.com',
  base: '/blog',
  trailingSlash: 'always',
  // Inline the ~3KB stylesheet: one fewer render-blocking request on every page.
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [mdx(), sitemap()],

  markdown: {
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    },
  },
});
