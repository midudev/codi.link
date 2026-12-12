import { defineConfig } from 'vite'
import localizedPages from './build/localized-pages.js'

export default defineConfig({
  plugins: [localizedPages()],
  worker: {
    format: 'es'
  },
  build: {
    // Only fingerprinted assets get immutable caching.
    assetsDir: 'static'
  }
})
