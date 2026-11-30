import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5188,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8018', changeOrigin: true, ws: true },
      '/health': { target: 'http://127.0.0.1:8018', changeOrigin: true },
    },
  },
})
