// Static site on GitHub Pages under the repo path (D18).
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://rampex1.github.io',
  base: '/running-portfolio',
  output: 'static',
});
