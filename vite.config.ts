/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { BRANDING } from './src/shared/branding';

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      // Single alias, no extra dependency: mirrors tsconfig.app.json's
      // "@/*" -> "./src/*" path mapping. This config object also backs
      // Vitest (see the `test` field below), so the alias applies there too.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // globPatterns below already precaches the manifest's icon files;
      // this avoids listing each one twice in the precache manifest.
      includeManifestIcons: false,
      manifest: {
        name: BRANDING.name,
        short_name: BRANDING.shortName,
        description: BRANDING.description,
        lang: 'es-PE',
        dir: 'ltr',
        display: 'standalone',
        theme_color: BRANDING.themeColor,
        background_color: BRANDING.backgroundColor,
        start_url: '/',
        scope: '/',
        categories: ['business', 'productivity'],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // @powersync/web's wa-sqlite WASM assets run up to ~2.5 MB each
        // (well past Workbox's 2 MiB default) and MUST be precached: the
        // whole point of this PWA is that SQLite/sync keep working
        // offline, so the SQLite engine itself can't be left uncached.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // See docs/DESIGN_NOTES.md for why these are spelled out explicitly.
        globPatterns: ['**/*.{js,css,html,wasm,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /(^|\.)supabase\.co$/.test(url.hostname) || /powersync/i.test(url.hostname),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  // @powersync/web ships web workers + WASM (via @journeyapps/wa-sqlite);
  // both must be excluded from Vite's dependency pre-bundling (esbuild
  // can't process worker/WASM assets) and workers must build as ES modules.
  // https://github.com/vitejs/vite/issues/11672#issuecomment-1415820673
  optimizeDeps: {
    exclude: ['@powersync/web', '@journeyapps/wa-sqlite'],
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
  },
});
