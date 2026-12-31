import { type APIRequestContext, expect, test } from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  uniqueName,
} from '../../support/api'
import { env } from '../../support/env'
import de from '../../support/i18n'
import { submitLogin } from '../../support/login'
import { waitForHydration } from '../../support/nuxt'
import { selectOption } from '../../support/vuetify'

interface UserEntry {
  id: number
  username: string
}

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

const password = 'E2e-Password-1234!'
let username: string
let adminRequest: APIRequestContext

const createUser = async (status: 'registered' | 'active') => {
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = permissionGroups.find((group) => group.name === 'user')

  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: { username, password, permissionGroupId: userGroup!.id, status },
  })
  expect(response.status()).toBe(200)
}

test.beforeEach(async () => {
  username = uniqueName('user')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await removeLeftovers<UserEntry>(
    adminRequest,
    '/admin/users',
    (user) => user.username === username,
    (user) => `/admin/users/${user.id}`,
  )
  await adminRequest.dispose()
})

test('admin creates a user and deletes it again', async ({ page }) => {
  await page.goto('/admin/users')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.users.dialog.username).fill(username)
  await dialog.getByLabel(de.pages.users.dialog.password).fill(password)
  await selectOption(dialog, de.pages.users.dialog.permissionGroupId, 'user')
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const row = page.getByRole('row').filter({ hasText: username })
  await expect(
    row.getByRole('cell', { name: 'user', exact: true }),
  ).toBeVisible()

  await row.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(row).toBeHidden()
})

test('the super user can be edited but not deleted', async ({ page }) => {
  await page.goto('/admin/users')

  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: env.adminUsername, exact: true }),
  })
  await expect(row.getByTestId('button-edit')).toBeVisible()
  await expect(row.getByTestId('button-delete')).toBeHidden()
})

test.describe('logging in as a created user', () => {
  // The user logs in through the dialog in a logged out browser instead of the stored admin session
  test.use({ storageState: { cookies: [], origins: [] } })

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
  })

  test('an active user without admin rights can log in but not open admin pages', async ({
    page,
  }) => {
    await createUser('active')

    await submitLogin(page, username, password)

    await expect(page.getByTestId('toast')).toContainText(de.login.success)
    await expect(
      page.getByRole('button', { name: de.login.logout }),
    ).toBeVisible()
    await expect(
      page
        .getByTestId('layout-sidebar')
        .getByText(de.menu.admin.title, { exact: true }),
    ).toBeHidden()

    // the settings page loads its data from a public route, every visitor needs the settings
    for (const path of ['/admin/users', '/admin/settings']) {
      await page.goto(path)

      await expect(page).toHaveURL('/')
    }
  })

  test('a registered user cannot log in before being activated', async ({
    page,
  }) => {
    await createUser('registered')

    await submitLogin(page, username, password)

    await expect(page.getByTestId('toast')).toContainText(de.login.error)
    await expect(
      page.getByRole('button', { name: de.login.logout }),
    ).toBeHidden()
  })
})
