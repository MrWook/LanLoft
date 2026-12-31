import {
  type APIRequestContext,
  type Browser,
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
import de from '../../support/i18n'
import { submitLogin } from '../../support/login'
import { waitForHydration } from '../../support/nuxt'

interface UserEntry {
  id: number
  username: string
}

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

const password = 'E2e-Password-1234!'
const newPassword = 'E2e-New-Password-5678!'
let username: string
let adminRequest: APIRequestContext

// A user of the user group, whose password the admin chose, logged in through the page in a browser of their own,
// which the caller closes
const loginAsNewUser = async (
  browser: Browser,
  { mustChangePassword }: { mustChangePassword: boolean },
) => {
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = permissionGroups.find((group) => group.name === 'user')
  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password,
      permissionGroupId: userGroup!.id,
      status: 'active',
      mustChangePassword,
    },
  })
  expect(response.status()).toBe(200)

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const user = await context.newPage()
  await user.goto('/general/rules')
  await waitForHydration(user)
  await submitLogin(user, username, password)
  await expect(user.getByTestId('toast')).toContainText(de.login.success)
  return { context, user }
}

const changePassword = async (
  page: Page,
  currentPassword: string,
  chosenPassword: string,
) => {
  await page.getByLabel(de.pages.profile.currentPassword).fill(currentPassword)
  await page
    .getByLabel(de.pages.profile.newPassword, { exact: true })
    .fill(chosenPassword)
  await page.getByLabel(de.pages.profile.confirmPassword).fill(chosenPassword)
  await page.getByRole('button', { name: de.form.save }).click()
}

const logout = async (page: Page) => {
  await page.getByRole('button', { name: de.login.logout }).click()
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
}

test.beforeEach(async () => {
  username = uniqueName('profile')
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

test('a user whose password the admin chose has to change it before anything else', async ({
  browser,
}) => {
  const { context, user } = await loginAsNewUser(browser, {
    mustChangePassword: true,
  })

  await expect(user).toHaveURL('/profile')
  await expect(user.getByTestId('profile-must-change-password')).toHaveText(
    de.pages.profile.mustChangePassword,
  )

  await user.goto('/gaming/gameSearch')
  await expect(user).toHaveURL('/profile')
  // the backend refuses as well, whatever the page does
  const refused = await user.request.get(apiUrl('/admin/users'))
  expect(refused.status()).toBe(403)
  expect((await refused.json()).code).toBe('passwordChangeRequired')

  await changePassword(user, password, newPassword)

  await expect(user.getByTestId('toast')).toContainText(
    de.pages.profile.changePassword.success,
  )
  await expect(user.getByTestId('profile-must-change-password')).toBeHidden()
  await user.goto('/gaming/gameSearch')
  await waitForHydration(user)
  await expect(user).toHaveURL('/gaming/gameSearch')

  // the next login takes the new password and stays on the page
  await logout(user)
  await submitLogin(user, username, newPassword)
  await expect(user.getByTestId('toast')).toContainText(de.login.success)
  await expect(user).toHaveURL('/gaming/gameSearch')
  await context.close()
})

test('a user changes the password on the profile the header links to', async ({
  browser,
}) => {
  const { context, user } = await loginAsNewUser(browser, {
    mustChangePassword: false,
  })
  await expect(user).toHaveURL('/general/rules')

  await user.getByTestId('profile-button').click()

  await expect(user).toHaveURL('/profile')
  await expect(user.getByTestId('profile-username')).toContainText(username)
  await expect(user.getByTestId('profile-must-change-password')).toBeHidden()

  await changePassword(user, 'definitely-not-the-password', newPassword)
  await expect(user.getByTestId('toast')).toContainText(
    de.fetch.errors.currentPasswordInvalid,
  )

  await changePassword(user, password, password)
  await expect(user.getByTestId('toast')).toContainText(
    de.fetch.errors.passwordUnchanged,
  )

  await changePassword(user, password, newPassword)
  await expect(user.getByTestId('toast')).toContainText(
    de.pages.profile.changePassword.success,
  )

  await logout(user)
  await submitLogin(user, username, password)
  await expect(user.getByTestId('toast')).toContainText(de.login.error)
  const loginDialog = user.getByRole('dialog')
  await loginDialog.getByLabel(de.login.password).fill(newPassword)
  await loginDialog.getByRole('button', { name: de.form.submit }).click()
  await expect(user.getByTestId('toast')).toContainText(de.login.success)
  await context.close()
})
