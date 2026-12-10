import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiPort = process.env.VITE_API_PORT || '4174'
const apiTarget = `http://127.0.0.1:${apiPort}`

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: ['es2020', 'chrome87', 'safari14'],
    cssTarget: ['chrome87', 'safari14'],
  },
  server: {
    proxy: {
      '/api': apiTarget,
      '/SavanoCine.apk': apiTarget,
    },
  },
  preview: {
    proxy: {
      '/api': apiTarget,
      '/SavanoCine.apk': apiTarget,
    },
  },
})
