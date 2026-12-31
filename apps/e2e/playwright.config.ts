import { defineConfig, devices } from '@playwright/test'
import { isAgent } from 'std-env'
import { ADMIN_STORAGE_STATE, env } from './support/env'

const isCi = Boolean(process.env.CI)

// an agent (Claude Code, Cursor, …) reads a dot per test and the failures in full, instead of a line per test
const getConsoleReporter = () => {
  if (isCi) {
    return 'github'
  }

  return isAgent ? 'dot' : 'list'
}

// No `webServer` on purpose: the suite expects frontend, backend and database to be running already.
export default defineConfig({
  testDir: './tests',
  outputDir: './reports/results',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  reporter: [
    [getConsoleReporter()],
    ['html', { outputFolder: './reports/html', open: 'never' }],
  ],
  use: {
    baseURL: env.baseUrl,
    // the app follows the `language` setting (de in the e2e seed) whatever the browser says; de-DE keeps the dates of
    // the browser itself in line with it
    locale: 'de-DE',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: 'public',
      testDir: './tests/public',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'admin',
      testDir: './tests/admin',
      use: {
        ...devices['Desktop Chrome'],
        storageState: ADMIN_STORAGE_STATE,
      },
      dependencies: ['setup'],
    },
    {
      name: 'announcements',
      testDir: './tests/announcements',
      use: {
        ...devices['Desktop Chrome'],
        storageState: ADMIN_STORAGE_STATE,
      },
      // its strip covers every open page, so it runs once the other specs are done
      dependencies: ['public', 'admin'],
    },
  ],
})
