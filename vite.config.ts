import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serve em /basslab-studio/. Cloudflare Pages (CF_PAGES=1), dev local e
// prévias servem na raiz. VITE_BASE força outro valor se precisar.
const base = process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/basslab-studio/' : '/');

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    // App instalável e utilizável offline (tablet no ensaio sem rede)
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'BassLab Studio',
        short_name: 'BassLab',
        description: 'Simulador e estúdio de estudo de contrabaixo elétrico de 4, 5 e 6 cordas.',
        lang: 'pt-BR',
        theme_color: '#0e0f12',
        background_color: '#0e0f12',
        display: 'standalone',
        orientation: 'any',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Inclui alphaTab, worker e Basic Pitch (chunks grandes) e os modelos do conversor e do baixista
        globPatterns: ['**/*.{js,css,html,png,svg,json,bin,woff2,glb}'],
        // Um baixista por professor: guarda só o padrão; os outros entram no cache quando escolhidos
        globIgnores: ['**/models/bassist/!(reggae-homem).glb'],
        runtimeCaching: [
          {
            urlPattern: /\/models\/bassist\/.+\.glb$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'baixistas', expiration: { maxEntries: 4 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  optimizeDeps: {
    exclude: ['@coderline/alphatab'],
  },
});
