import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Screens load lazily in the app; the dev server prepares them up front so the first visit is not slow.
  server: { warmup: { clientFiles: ['./src/features/**/*.tsx'] } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        name: 'MehnatMoney AI',
        short_name: 'MehnatMoney',
        description: 'Voice-first wage diary for daily-wage workers, in Hindi and English.',
        lang: 'hi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f7f5',
        theme_color: '#C62828',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Only the app shell is cached. Supabase data, voice functions and audio always go to the network.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,ttf}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/functions\//, /^\/rest\//, /^\/auth\//],
        runtimeCaching: [],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  resolve: { alias: {
    '@core': fileURLToPath(new URL('./packages/core/src', import.meta.url)),
    '@': fileURLToPath(new URL('./src', import.meta.url)),
  } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => id.includes('node_modules/@supabase') ? 'supabase'
          : id.includes('node_modules/zod') ? 'zod'
          : id.includes('node_modules/react') || id.includes('node_modules/scheduler') ? 'react'
          : undefined,
      },
    },
  },
});
