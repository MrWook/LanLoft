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
      all: true,
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './specs/coverage',
      include: ['src/**/*.ts'],
    },
    reporters: ['default', 'junit'],
    outputFile: './specs/reports/junit.xml',
  },
})
