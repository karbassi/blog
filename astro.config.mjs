import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { postImages } from './src/lib/post-images.mjs';
import { lastmodSerializer } from './src/lib/sitemap-lastmod.mjs';

export default defineConfig({
  site: 'https://karbassi.com',
  base: '/blog',
  trailingSlash: 'always',
  // Inline the ~3KB stylesheet: one fewer render-blocking request on every page.
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [mdx(), sitemap({ serialize: lastmodSerializer('/blog') })],

  markdown: {
    processor: satteri({ hastPlugins: [postImages()] }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    },
  },
});
