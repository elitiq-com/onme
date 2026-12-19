import { defineConfig } from 'vite'
import { swPlugin } from './scripts/sw-plugin.mjs'

// base './' keeps every URL relative, so the build works from any sub-path
// (GitHub Pages project sites, Netlify, Cloudflare Pages, a plain folder).
export default defineConfig({
  base: './',
  plugins: [swPlugin()],
  test: { include: ['test/**/*.test.js'] },
})
