import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'
import { isAgent } from 'std-env'
import { VISUAL_ADMIN_STORAGE_STATE, visual } from './visual/env'

// Screenshots of every page, compared against the ones committed in visual/__screenshots__
// (`--update-snapshots` replaces them). Unlike playwright.config.ts this starts the app itself: a backend on a
// throwaway database with fixed example data and a production build of the frontend, next to a running `bun run dev`.
export default defineConfig({
  testDir: './visual',
  outputDir: './reports/visual/results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  fullyParallel: true,
  reporter: [
    // an agent (Claude Code, Cursor, …) reads a dot per test and the failures in full, instead of a line per test
    [isAgent ? 'dot' : 'list'],
    ['html', { outputFolder: './reports/visual/html', open: 'never' }],
  ],
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: visual.baseUrl,
    locale: 'en-US',
    timezoneId: visual.timezone,
    // the PWA's service worker would answer from its cache
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: 'admin',
      use: {
        ...devices['Desktop Chrome'],
        // the width of Lighthouse's desktop preset, which shows the sidebar next to the content, and tall enough for
        // the admin's whole sidebar (see pages.spec.ts)
        viewport: { width: 1350, height: 1984 },
        storageState: VISUAL_ADMIN_STORAGE_STATE,
      },
      dependencies: ['setup'],
    },
    {
      // every page and dialog again on a phone, in Chromium like the desktop screenshots, with the baselines in their
      // own folder so the desktop ones keep their names
      name: 'mobile',
      use: {
        ...devices['Pixel 5'],
        storageState: VISUAL_ADMIN_STORAGE_STATE,
      },
      snapshotPathTemplate:
        '{testDir}/__screenshots__/{platform}/mobile/{arg}{ext}',
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      command: 'bun run visual:server',
      cwd: path.join(__dirname, '../backend'),
      url: `${visual.apiUrl}/.well-known/server-health`,
      env: {
        VISUAL_API_PORT: String(visual.apiPort),
        VISUAL_FRONTEND_URL: visual.baseUrl,
        VISUAL_ADMIN_PASSWORD: visual.adminPassword,
      },
      // pulling the MariaDB image on the first run takes a while
      timeout: 180_000,
      // lets the server stop its database container
      gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    },
    {
      command:
        'bun run nuxt build --envName visual && node --import ../e2e/visual/fixedClock.mts .output/visual/server/index.mjs',
      cwd: path.join(__dirname, '../frontend'),
      url: visual.baseUrl,
      env: {
        NITRO_PORT: String(visual.frontendPort),
        TZ: visual.timezone,
        VISUAL_FIXED_TIME: visual.fixedTime,
        LAN_LOFT_API_URL: visual.apiUrl,
        LAN_LOFT_PUBLIC_API_URL: visual.apiUrl,
        LAN_LOFT_BASE_URL: visual.baseUrl,
      },
      timeout: 300_000,
    },
  ],
})
