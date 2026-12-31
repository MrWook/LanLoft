import { defineConfig } from 'vitest/config'
import path from 'node:path'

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
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './tests/coverage',
      include: ['src/**/*.ts'],
    },
    reporters: ['default', 'junit'],
    outputFile: './tests/reports/junit.xml',
    globalSetup: 'tests/setup/setupVitest.ts',
    mockReset: true,
  },
})
