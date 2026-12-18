import { defineConfig } from 'vite'

// base './' keeps every URL relative, so the build works from any sub-path
// (GitHub Pages project sites, Netlify, Cloudflare Pages, a plain folder).
export default defineConfig({
  base: './',
  test: { include: ['test/**/*.test.js'] },
})
