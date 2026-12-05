import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {loadFirebaseConfig} from './src/lib/firebaseConfig.ts';

export default defineConfig(({mode, command}) => {
  const env = loadEnv(mode, '.', '');
  if (command === 'build') {
    const mergedEnv = { ...env, ...process.env };
    const hasExplicitViteEnv = Boolean(
      mergedEnv.VITE_FIREBASE_PROJECT_ID ||
        mergedEnv.VITE_FIREBASE_APP_ID ||
        mergedEnv.VITE_FIREBASE_API_KEY ||
        mergedEnv.VITE_FIREBASE_AUTH_DOMAIN ||
        mergedEnv.VITE_FIRESTORE_DATABASE_ID ||
        mergedEnv.VITE_TURNSTILE_SITE_KEY
    );
    const hasModeEnvFile =
      fs.existsSync(path.resolve(import.meta.dirname, `.env.${mode}`)) ||
      fs.existsSync(path.resolve(import.meta.dirname, `.env.${mode}.local`));
    const hasAppletConfig = fs.existsSync(path.resolve(import.meta.dirname, 'firebase-applet-config.json'));

    if (mode === 'production' || hasExplicitViteEnv || hasModeEnvFile || !hasAppletConfig) {
      loadFirebaseConfig(mergedEnv);
      if (!env.VITE_TURNSTILE_SITE_KEY && !process.env.VITE_TURNSTILE_SITE_KEY) {
        throw new Error('Missing public build setting: VITE_TURNSTILE_SITE_KEY');
      }
    }
  }
  const mapsKey =
    env.GOOGLE_MAPS_PLATFORM_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    '';
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'logo-dark-icon.svg',
          'logo-horizontal-light.svg',
          'manifest.json',
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: false,
        workbox: {
          navigateFallbackDenylist: [/^\/api(?:\/|$)/],
          globPatterns: ['index.html', 'manifest.json', 'favicon.svg', 'pwa-192x192.png'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'wasla-app-chunks',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpe?g|webp|avif|gif)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'wasla-images',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    define: {
      'process.env.GOOGLE_MAPS_PLATFORM_KEY': JSON.stringify(mapsKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
