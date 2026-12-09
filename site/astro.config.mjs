import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://sacridini.github.io',
  base: '/Awesome-Geospatial',
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' },
});
