import { expect, type Page, test } from '@playwright/test'
import { env } from '../../support/env'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

const submitLogin = async (page: Page, username: string, password: string) => {
  await page.getByRole('button', { name: de.login.login, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.login.username).fill(username)
  await dialog.getByLabel(de.login.password).fill(password)
  await dialog.getByRole('button', { name: de.form.submit }).click()
}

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
