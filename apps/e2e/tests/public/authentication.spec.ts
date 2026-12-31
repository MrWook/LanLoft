import { expect, test } from '@playwright/test'
import { env } from '../../support/env'
import de from '../../support/i18n'
import { submitLogin } from '../../support/login'
import { waitForHydration } from '../../support/nuxt'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)
})

test('admin can log in and out through the login dialog', async ({ page }) => {
  await submitLogin(page, env.adminUsername, env.adminPassword)

  await expect(page.getByTestId('toast')).toContainText(de.login.success)
  const logoutButton = page.getByRole('button', { name: de.login.logout })
  await expect(logoutButton).toBeVisible()

  await logoutButton.click()

  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
  await expect(logoutButton).toBeHidden()
})

test('login with a wrong password is rejected', async ({ page }) => {
  await submitLogin(page, env.adminUsername, 'definitely-not-the-password')

  await expect(page.getByTestId('toast')).toContainText(de.login.error)
  await expect(page.getByRole('button', { name: de.login.logout })).toBeHidden()
})
