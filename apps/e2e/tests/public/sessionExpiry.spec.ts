import { expect, test } from '@playwright/test'
import { env } from '../../support/env'
import de from '../../support/i18n'
import { submitLogin } from '../../support/login'
import { waitForHydration } from '../../support/nuxt'

// The JWT lives for 3 days and the frontend checks the expiry on every client-side navigation.
// Logs in through the dialog, so this covers the `exp` from the login response;
// tests/admin/sessionExpiry.spec.ts covers the `exp` restored through /authenticate/me on page load.
const afterExpiry = 4 * 24 * 60 * 60 * 1000

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.goto('/general/rules')
  await waitForHydration(page)
  await submitLogin(page, env.adminUsername, env.adminPassword)
  await expect(
    page.getByRole('button', { name: de.login.logout }),
  ).toBeVisible()

  // A fast forward would fire the timers: the socket would miss its pong, reconnect and check the user again, which
  // logs the expired session out before the navigation these tests are about.
  await page.clock.setSystemTime(Date.now() + afterExpiry)
})

test('navigating to another page logs out and redirects home', async ({
  page,
}) => {
  const sidebar = page.getByTestId('layout-sidebar')
  await sidebar.getByText(de.menu.general.timetable, { exact: true }).click()

  await expect(page).toHaveURL('/')
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
})

test('navigating home logs out without a redirect loop', async ({ page }) => {
  // the link is named after the LAN party, which tests/admin/settings.spec.ts renames, and the header also links
  // to the profile
  await page.getByTestId('layout-header').locator('a[href="/"]').click()

  await expect(page).toHaveURL('/')
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
})
