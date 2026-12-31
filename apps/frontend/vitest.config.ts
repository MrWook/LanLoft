/// <reference types="vitest" />
import path from 'path'
import { defineConfig } from 'vite'
import type { ViteUserConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

const vitestConfig: ViteUserConfig = {
  resolve: {
    alias: [
      {
        find: '~',
        replacement: path.resolve(__dirname, 'src'),
      },
      {
        find: '~~',
        replacement: __dirname,
      },
      {
        find: '@',
        replacement: path.resolve(__dirname, 'src'),
      },
      {
        find: '@@',
        replacement: __dirname,
      },
    ],
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: 'test/setupTests.ts',
    // includeSource: ['(components|common|pages|layouts))/*.{js,ts,vue}'],
    coverage: {
      all: true,
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './test/coverage',
      include: ['src/**/*'],
      exclude: ['src/plugins/**/*', 'src/modules/**/*', '**/*.props.ts'],
    },
    reporters: ['default', 'junit'],
    outputFile: './test/reports/junit.xml',
    server: {
      deps: {
        inline: ['vuetify', 'vitest-canvas-mock'],
      },
    },
    watch: false,
  },
}

export default defineConfig({
  // @ts-expect-error
  plugins: [vue()],
  ...vitestConfig,
})
