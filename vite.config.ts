import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The one base-path setting: feeds Vite, the router basename (via BASE_URL) and the PWA scope.
const base = process.env.A_TOOLS_BASE ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // src/main.tsx registers the service worker itself, in production builds only.
      injectRegister: false,
      manifest: {
        name: 'a-tools',
        short_name: 'a-tools',
        description: 'Nice tools for developers with great UX.',
        display: 'standalone',
        theme_color: '#f5f3ff',
        background_color: '#f5f3ff',
        start_url: base,
        scope: base,
        // Generated from public/logo.svg by `npm run icons`.
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
})
