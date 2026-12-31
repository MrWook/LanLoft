import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true })],
  resolve: {
    // Same aliases Nuxt sets up, see srcDir in nuxt.config.ts
    alias: {
      '~~': import.meta.dirname,
      '~': path.join(import.meta.dirname, 'apps/frontend'),
    },
  },
  test: {
    server: {
      deps: {
        // Vuetify components import their css, which only Vite can handle
        inline: ['vuetify'],
      },
    },
    environment: 'node',
    setupFiles: ['tests/setup/nuxt.ts', 'tests/setup/dom.ts'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './tests/coverage',
      include: ['apps/**/*.ts', 'apps/**/*.vue'],
    },
    reporters: ['default', 'junit'],
    outputFile: './tests/reports/junit.xml',
    // Default since Vitest 5, the specs count the calls of each test
    clearMocks: true,
  },
})
