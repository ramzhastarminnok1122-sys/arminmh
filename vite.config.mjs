import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'assets/**/*.woff2', 'assets/images/*.webp', 'assets/images/*.jpg'],
      manifest: {
        name: 'امداد باتری شبانه‌روزی چابهار',
        short_name: 'امداد باتری',
        description: 'اعزام تکنسین و نصب باتری در محل (چابهار و ریمدان)',
        theme_color: '#0a1226',
        background_color: '#0a1226',
        display: 'standalone',
        dir: 'rtl',
        lang: 'fa',
        icons: [
          {
            src: '/assets/images/speed-dial-icon.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/assets/images/speed-dial-icon.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  build: {
    target: 'es2018',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          map: ['leaflet'],
          tour: ['react-joyride']
        }
      }
    }
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true
      }
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true
  }
});
