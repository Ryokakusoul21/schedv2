import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // The 3D scene is a standalone page shown in an iframe; without this the service worker answers it with the app shell.
      workbox: { importScripts: ['push-sw.js'], navigateFallbackDenylist: [/^\/campus-3d\.html/] },
      // The big 512px install icons are only needed at install time, so they stay out of the offline pre-cache;
      // the small header seal and tab icon are cached so the logo still shows offline.
      includeManifestIcons: false,
      includeAssets: ['brand/granby-logo.png', 'favicon.png'],
      manifest: {
        name: 'Granby Colleges of Science and Technology', short_name: 'Granby', start_url: '/', display: 'standalone',
        background_color: '#F7F6F1', theme_color: '#203D63',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // phones crop this one to a circle or rounded square, so the seal has a safe margin inside a white square
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
