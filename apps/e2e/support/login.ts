import type { Page } from '@playwright/test'
import de from './i18n'

export const submitLogin = async (
  page: Page,
  username: string,
  password: string,
) => {
  // the header's button, since a page that needs an account offers a login button of its own as well
  await page.getByTestId('login-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.login.username).fill(username)
  await dialog.getByLabel(de.login.password).fill(password)
  await dialog.getByRole('button', { name: de.form.submit }).click()
}
