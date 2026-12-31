import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

// The stored admin session is restored through /authenticate/me on page load, so this covers the `exp` from that
// response; tests/public/sessionExpiry.spec.ts covers the `exp` from the login response.
const afterExpiry = 4 * 24 * 60 * 60 * 1000

test('an expired restored session is logged out and redirected home on the next navigation', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/general/rules')
  await waitForHydration(page)
  await expect(
    page.getByRole('button', { name: de.login.logout }),
  ).toBeVisible()

  await page.clock.fastForward(afterExpiry)
  const sidebar = page.getByTestId('layout-sidebar')
  await sidebar.getByText(de.menu.gaming.title, { exact: true }).click()
  await sidebar.getByText(de.menu.gaming.timetable, { exact: true }).click()

  await expect(page).toHaveURL('/')
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
})
