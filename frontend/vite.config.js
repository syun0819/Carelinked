import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/api': {
        target: 'https://carelinked-api.carelinked-yujie.workers.dev',
        changeOrigin: true,
      },
      '/case-api': 'http://127.0.0.1:5080',
    },
  },
})
