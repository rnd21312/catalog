import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/* در npm run dev همان API ورسل روی سرور Vite اجرا می‌شود (ذخیره در .data/db.json)
   تا ورود، سفارش و پنل‌ها بدون vercel dev و بدون Redis قابل تست باشند. */
const devApi = {
  name: 'petnode-dev-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url.startsWith('/api/')) return next()
      try {
        const { handle } = await server.ssrLoadModule('/api/_lib/routes.js')
        await handle(req, res)
      } catch (e) {
        next(e)
      }
    })
  },
}

export default defineConfig({
  plugins: [
    devApi,
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.webp', 'icon-180.png', 'badge-96.png', 'products/*.webp'],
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
        // لینک‌های همین دامنه به‌جای مرورگر، در اپ نصب‌شده باز شوند
        handle_links: 'preferred',
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        prefer_related_applications: false,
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
        // چانک‌های سنگین PDF فقط لحظهٔ کلیک لازم‌اند — نصب اپ را چاق نکنند
        globIgnores: ['**/jspdf*', '**/html2canvas*', '**/index.es-*', '**/purify.es-*'],
        cleanupOutdatedCaches: true,
        // رویدادهای push و کلیک روی اعلان (public/push-sw.js)
        importScripts: ['/push-sw.js'],
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        // /api از سرویس‌ورکر رد می‌شود تا کاتالوگ همیشه تازه خوانده شود
        navigateFallbackDenylist: [/^\/api\//, /^\/qr\./],
        runtimeCaching: [
          {
            // تصویرهای آپلودی آدرس یکتا دارند و هرگز عوض نمی‌شوند
            urlPattern: /\/api\/img\//,
            handler: 'CacheFirst',
            options: { cacheName: 'uploads', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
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
