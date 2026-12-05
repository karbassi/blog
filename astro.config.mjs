import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { postImages } from './src/lib/post-images.mjs';

export default defineConfig({
  site: 'https://karbassi.com',
  base: '/blog',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [mdx(), sitemap()],

  markdown: {
    processor: satteri({ hastPlugins: [postImages()] }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    },
  },
});
