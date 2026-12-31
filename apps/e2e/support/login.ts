import type { Page } from '@playwright/test'
import de from './i18n'

export const submitLogin = async (
  page: Page,
  username: string,
  password: string,
) => {
  await page.getByRole('button', { name: de.login.login, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.login.username).fill(username)
  await dialog.getByLabel(de.login.password).fill(password)
  await dialog.getByRole('button', { name: de.form.submit }).click()
}
