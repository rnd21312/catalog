import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.webp', 'icon-180.png', 'products/*.webp'],
      manifest: {
        // id ثابت: اگر روزی start_url عوض شود، مرورگر اپ را همان اپ قبلی می‌شناسد
        id: '/',
        name: 'PETNODE — کاتالوگ دیجیتال',
        short_name: 'PETNODE',
        description: 'کاتالوگ عمده اکسسوری حیوانات خانگی پت‌نُد',
        dir: 'rtl',
        lang: 'fa',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        background_color: '#fffafc',
        theme_color: '#e6187a',
        categories: ['shopping', 'business'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,webp,png,svg,woff2}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        // /api از سرویس‌ورکر رد می‌شود تا کاتالوگ همیشه تازه خوانده شود
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2020' },
})
