import { expect, test } from '@playwright/test'
import { env } from '../../support/env'
import de from '../../support/i18n'

// Runs with the stored admin session from tests/auth.setup.ts
const adminPages = [
  '/admin/users',
  '/admin/settings',
  '/admin/games',
  '/admin/feedback',
]

test('logged in admin sees the admin menu', async ({ page }) => {
  await page.goto('/')

  await expect(
    page.getByRole('button', { name: de.login.logout }),
  ).toBeVisible()
  await expect(
    page
      .getByTestId('layout-sidebar')
      .getByText(de.menu.admin.title, { exact: true }),
  ).toBeVisible()
})

for (const path of adminPages) {
  test(`admin page ${path} loads`, async ({ page }) => {
    const response = await page.goto(path)

    expect(response?.status()).toBeLessThan(400)
    await expect(page).toHaveURL(path)
    await expect(page.getByTestId('layout-content')).toBeVisible()
  })
}

// Counterpart of tests/public/readOnly.spec.ts
const editablePages = [
  '/general/rules',
  '/general/downloads',
  '/gaming/gameInformation',
  '/gaming/server',
  '/gaming/timetable',
]

for (const path of editablePages) {
  test(`admin can add content on ${path}`, async ({ page }) => {
    await page.goto(path)

    await expect(page.getByTestId('dialog-open-add')).toBeVisible()
  })
}

test('users page lists the admin user', async ({ page }) => {
  await page.goto('/admin/users')

  await expect(
    page.getByRole('cell', { name: env.adminUsername, exact: true }),
  ).toBeVisible()
})
