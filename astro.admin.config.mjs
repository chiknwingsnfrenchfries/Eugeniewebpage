import { defineConfig } from 'astro/config'

// Fourth build: Eugénie's admin for the client portal, admin.eugeniedo.com (Cloudflare Pages project admin-eugeniedo).
//   npm run build:admin  →  dist-admin/
// Kept on its own domain, apart from client.eugeniedo.com, so the admin login never shares a
// browser origin with the client pages. Reuses the portal's layout, styles and API helper.
export default defineConfig({
  site: 'https://admin.eugeniedo.com',
  srcDir: './src-admin',
  publicDir: './public-admin',
  outDir: './dist-admin',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Never inline scripts: the Content-Security-Policy in _headers allows only script files.
  vite: { build: { assetsInlineLimit: 0 } },
})
