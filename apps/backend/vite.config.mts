import { defineConfig } from 'vitest/config'

export default defineConfig({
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
