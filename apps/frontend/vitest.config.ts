import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { isAgent, isCI } from 'std-env'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true })],
  resolve: {
    // Same aliases Nuxt sets up, Nuxt 4's srcDir is app/
    alias: {
      '~~': import.meta.dirname,
      '~': path.join(import.meta.dirname, 'app'),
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
      // An agent (Claude Code, Cursor, …) reads the totals only, the table of every file is in the html report
      reporter: [isAgent ? 'text-summary' : 'text', 'json', 'html'],
      reportsDirectory: './tests/coverage',
      include: ['{app,server}/**/*.ts', 'app/**/*.vue'],
    },
    // An agent reads the failed tests and the totals, without the console output of the tests that passed
    reporters: [isAgent ? 'minimal' : 'default', 'junit'],
    outputFile: './tests/reports/junit.xml',
    // Default since Vitest 5, the specs count the calls of each test
    clearMocks: true,
    // The default, stated so Vitest stops suggesting `isolate: false` at the end of every run
    isolate: true,
    // On a laptop half the cores leave room for the editor and the dev servers, a CI runner has nothing else to do
    maxWorkers: isCI ? undefined : '50%',
  },
})
