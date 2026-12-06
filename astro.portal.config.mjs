import { defineConfig } from 'astro/config'

// Third build: the client portal for client.eugeniedo.com (Cloudflare Pages project client-eugeniedo).
//   npm run build:portal  →  dist-portal/
// Static pages; the code check, documents and admin all go through the
// `client-portal` Supabase Edge Function (supabase/functions/client-portal).
export default defineConfig({
  site: 'https://client.eugeniedo.com',
  srcDir: './src-portal',
  publicDir: './public-portal',
  outDir: './dist-portal',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Never inline scripts: the Content-Security-Policy in _headers allows only script files.
  vite: { build: { assetsInlineLimit: 0 } },
})
