import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'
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
import { editablePages } from '../../support/pages'
import { selectOption } from '../../support/vuetify'
import { required } from '../../support/required'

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
  const userGroup = required(
    permissionGroups.find((group) => group.name === 'user'),
    'the user group',
  )

  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password,
      permissionGroupId: userGroup.id,
      status,
      mustChangePassword: false,
    },
  })
  expect(response.status()).toBe(200)
}

// The row of the test's user, found through the search, since the users the parallel tests create can push it off the
// first page of the table
const userRow = async (page: Page) => {
  await page
    .getByRole('textbox', { name: de.pages.users.filters.search })
    .fill(username)
  return page.getByRole('row').filter({ hasText: username })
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
  await dialog
    .getByLabel(de.pages.users.dialog.password, { exact: true })
    .fill(password)
  await selectOption(dialog, de.pages.users.dialog.permissionGroupId, 'user')
  // a user the admin creates starts active, not as a sign-up waiting for approval, whose row would reject it
  await expect(
    dialog.getByRole('combobox', { name: de.pages.users.dialog.status }),
  ).toHaveValue(de.pages.users.status.active)
  // the admin chose the password, so the user replaces it at the first login
  await expect(
    dialog.getByLabel(de.pages.users.dialog.mustChangePassword),
  ).toBeChecked()
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const row = await userRow(page)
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

test('a registered user can log in after an admin activated them', async ({
  browser,
  page,
}) => {
  await createUser('registered')
  await page.goto('/admin/users')
  await waitForHydration(page)

  const row = await userRow(page)
  await expect(
    row.getByRole('cell', {
      name: de.pages.users.status.registered,
      exact: true,
    }),
  ).toBeVisible()
  await row.getByTestId('button-edit').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(de.pages.users.dialog.username)).toHaveValue(
    username,
  )
  await selectOption(
    dialog,
    de.pages.users.dialog.status,
    de.pages.users.status.active,
  )
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await expect(
    row.getByRole('cell', {
      name: de.pages.users.status.active,
      exact: true,
    }),
  ).toBeVisible()

  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/')
  await waitForHydration(visitor)
  // the password field was left empty while editing, so the password stays the same
  await submitLogin(visitor, username, password)

  await expect(visitor.getByTestId('toast')).toContainText(de.login.success)
  await visitorContext.close()
})

test('admin moves a user to another permission group', async ({ page }) => {
  await createUser('active')
  await page.goto('/admin/users')
  await waitForHydration(page)

  const row = await userRow(page)
  await expect(
    row.getByRole('cell', { name: 'user', exact: true }),
  ).toBeVisible()
  await row.getByTestId('button-edit').click()
  const dialog = page.getByRole('dialog')
  await selectOption(dialog, de.pages.users.dialog.permissionGroupId, 'admin')
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await page.reload()
  await expect(
    row.getByRole('cell', { name: 'admin', exact: true }),
  ).toBeVisible()
})

test('a user can only log in with the new password after an admin changed it', async ({
  browser,
  page,
}) => {
  const newPassword = 'E2e-New-Password-5678!'
  await createUser('active')
  await page.goto('/admin/users')
  await waitForHydration(page)

  const row = await userRow(page)
  await row.getByTestId('button-edit').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel(de.pages.users.dialog.password, { exact: true })
    .fill(newPassword)
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )

  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/')
  await waitForHydration(visitor)
  await submitLogin(visitor, username, password)

  await expect(visitor.getByTestId('toast')).toContainText(de.login.error)

  // the login dialog stays open after a failed login
  const loginDialog = visitor.getByRole('dialog')
  await loginDialog.getByLabel(de.login.password).fill(newPassword)
  await loginDialog.getByRole('button', { name: de.form.submit }).click()

  await expect(visitor.getByTestId('toast')).toContainText(de.login.success)
  await visitorContext.close()
})

test('a user an admin flagged has to choose a new password at the next login', async ({
  browser,
  page,
}) => {
  await createUser('active')
  await page.goto('/admin/users')
  await waitForHydration(page)

  const row = await userRow(page)
  await row.getByTestId('button-edit').click()
  const dialog = page.getByRole('dialog')
  const mustChangePassword = dialog.getByLabel(
    de.pages.users.dialog.mustChangePassword,
  )
  await expect(mustChangePassword).not.toBeChecked()
  await mustChangePassword.check()
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )

  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/')
  await waitForHydration(visitor)
  await submitLogin(visitor, username, password)

  await expect(visitor.getByTestId('toast')).toContainText(de.login.success)
  await expect(visitor).toHaveURL('/profile')
  await expect(
    visitor.getByTestId('profile-must-change-password'),
  ).toBeVisible()
  await visitorContext.close()
})

test('the super user can be edited but not deleted', async ({ page }) => {
  await page.goto('/admin/users')
  await waitForHydration(page)

  // Matched by the group column, which names the super user only "Superuser": other tests move their users into the
  // permission group "admin", so a cell "admin" doesn't tell the rows apart
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', {
      name: de.pages.users.superUser,
      exact: true,
    }),
  })
  await expect(row).toContainText(env.adminUsername)
  await expect(row.getByTestId('button-delete')).toBeHidden()
  await row.getByTestId('button-edit').click()

  // the backend rejects changing the permission group or status of the super user
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(de.pages.users.dialog.username)).toHaveValue(
    env.adminUsername,
  )
  await expect(
    dialog.getByRole('combobox', {
      name: de.pages.users.dialog.permissionGroupId,
    }),
  ).toBeHidden()
  await expect(
    dialog.getByRole('combobox', { name: de.pages.users.dialog.status }),
  ).toBeHidden()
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
    await expect(
      page
        .getByTestId('layout-sidebar')
        .getByText(de.menu.system.title, { exact: true }),
    ).toBeHidden()

    // the settings page loads its data from a public route, every visitor needs the settings
    for (const path of ['/admin/users', '/admin/settings']) {
      const response = await page.goto(path)

      expect(response?.status()).toBe(403)
      await expect(page).toHaveURL(path)
      await expect(
        page.getByRole('heading', { name: de.errorPage.accessDenied.title }),
      ).toBeVisible()
    }
  })

  // Counterpart of tests/public/readOnly.spec.ts for a logged in visitor
  test('an active user without admin rights cannot change the content pages', async ({
    page,
  }) => {
    await createUser('active')

    await submitLogin(page, username, password)

    await expect(page.getByTestId('toast')).toContainText(de.login.success)
    for (const path of editablePages) {
      await page.goto(path)
      await waitForHydration(page)

      await expect(
        page.getByRole('button', { name: de.login.logout }),
      ).toBeVisible()
      await expect(page.getByTestId('dialog-open-add')).toHaveCount(0)
      await expect(page.getByTestId('button-delete')).toHaveCount(0)
      await expect(page.getByTestId('button-edit')).toHaveCount(0)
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
