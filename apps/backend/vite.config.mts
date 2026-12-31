import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { isAgent } from 'std-env'

export default defineConfig({
  resolve: {
    alias: {
      '~': path.resolve(import.meta.dirname, './'),
    },
  },
  test: {
    server: {
      deps: {
        inline: ['@fastify/autoload'],
      },
    },
    environment: 'node',
    coverage: {
      // an agent (Claude Code, Cursor, …) reads the totals only, the table of every file is in the html report
      reporter: [isAgent ? 'text-summary' : 'text', 'json', 'html'],
      reportsDirectory: './tests/coverage',
      include: ['src/**/*.ts'],
    },
    // an agent reads the failed tests and the totals, without the console output of the tests that passed
    reporters: [isAgent ? 'minimal' : 'default', 'junit'],
    outputFile: './tests/reports/junit.xml',
    globalSetup: 'tests/setup/setupVitest.ts',
    mockReset: true,
  },
})
