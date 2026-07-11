/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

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
      manifest: {
        name: 'Farmacia Inventario',
        short_name: 'Inventario',
        description: 'Sistema de gestión de inventarios para farmacia — offline-first',
        lang: 'es-PE',
        display: 'standalone',
        theme_color: '#0f766e',
        background_color: '#ffffff',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
  },
});
