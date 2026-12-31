import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Safari de iPhone que aún se usan (iOS 16.4 es lo mínimo de Tailwind 4).
  build: { target: ['es2022', 'safari16.4', 'chrome111'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Bus Alacant · Horarios',
        short_name: 'Bus Alacant',
        description: 'Próximos autobuses urbanos de Alicante con el horario oficial. Funciona sin conexión.',
        theme_color: '#B3122B',
        background_color: '#F6F5F3',
        display: 'standalone',
        start_url: './',
        scope: './',
        lang: 'es',
        categories: ['travel', 'navigation'],
        icons: [
          { src: './pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: './pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: './pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Cómo ir', url: './#/ir', icons: [{ src: './pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Líneas', url: './#/lineas', icons: [{ src: './pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'] },
    }),
  ],
});
