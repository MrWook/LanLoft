import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // Same aliases Nuxt sets up, see srcDir in nuxt.config.ts
    alias: {
      '~~': import.meta.dirname,
      '~': path.join(import.meta.dirname, 'apps/frontend'),
    },
  },
  test: {
    environment: 'node',
  },
})
