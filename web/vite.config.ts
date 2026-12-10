import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The browser talks to the API through the Vite dev server (same address),
// so the sign-in cookie works without CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/health': 'http://localhost:3000',
    },
  },
})
