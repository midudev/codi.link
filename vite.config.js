import { defineConfig } from 'vite'
import localizedPages from './build/localized-pages.js'

export default defineConfig({
  plugins: [localizedPages()],
  worker: {
    format: 'es'
  },
  build: {
    // Only fingerprinted assets get immutable caching.
    assetsDir: 'static',
    // Monaco also uses Vite's preload helper. Keeping the helper out of the
    // entry prevents unrelated UI edits from invalidating the entire editor.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'preload', test: /vite\/preload-helper\.js$/ }]
        }
      }
    }
  }
})
