import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  request as playwrightRequest,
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
import { required } from '../../support/required'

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
  const userGroup = required(
    permissionGroups.find((group) => group.name === 'user'),
    'the user group',
  )
  const response = await adminRequest.post(apiUrl('/admin/users'), {
    data: {
      username,
      password,
      permissionGroupId: userGroup.id,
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
  await page
    .getByTestId('profile-password')
    .getByRole('button', { name: de.pages.profile.passwordTitle })
    .click()
}

const logout = async (page: Page) => {
  await page.getByRole('button', { name: de.login.logout }).click()
  await expect(
    page.getByRole('button', { name: de.login.login, exact: true }),
  ).toBeVisible()
}

// A second session of the user, as from another device, which the caller disposes
const loginElsewhere = async (currentPassword: string) => {
  const session = await playwrightRequest.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const response = await session.post(apiUrl('/authenticate/login'), {
    data: { username, password: currentPassword },
  })
  expect(response.status()).toBe(200)
  const { userId } = (await response.json()) as { userId: number }
  return { session, userId }
}

const sessionStatus = async (session: APIRequestContext) => {
  const response = await session.post(apiUrl('/authenticate/me'))
  return ((await response.json()) as { status: string }).status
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
  // the redirect loads the profile anew, and a field filled before the hydration is emptied by it
  await waitForHydration(user)
  // the backend refuses as well, whatever the page does
  const refused = await user.request.get(apiUrl('/admin/users'))
  expect(refused.status()).toBe(403)
  const { code } = (await refused.json()) as { code: string }
  expect(code).toBe('passwordChangeRequired')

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
  // the header leads to the profile tab, the password sits in the account tab
  await waitForHydration(user)
  await user.getByTestId('profile-tab-account').click()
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

test('a password change ends the other sessions of the user but keeps the one that changed it', async ({
  browser,
}) => {
  const { context, user } = await loginAsNewUser(browser, {
    mustChangePassword: false,
  })
  const { session: otherSession } = await loginElsewhere(password)
  expect(await sessionStatus(otherSession)).toBe('loggedIn')

  await user.goto('/profile?tab=account')
  await waitForHydration(user)
  await changePassword(user, password, newPassword)
  await expect(user.getByTestId('toast')).toContainText(
    de.pages.profile.changePassword.success,
  )

  expect(await sessionStatus(otherSession)).toBe('invalid')
  const refused = await otherSession.get(apiUrl('/admin/users'))
  expect(refused.status()).toBe(401)

  // the page got a fresh cookie with the change, so it stays logged in, also after a reload
  expect(await sessionStatus(user.request)).toBe('loggedIn')
  await user.reload()
  await waitForHydration(user)
  await expect(
    user.getByRole('button', { name: de.login.logout }),
  ).toBeVisible()

  await otherSession.dispose()
  await context.close()
})

test('a password an admin sets ends the sessions of the user', async ({
  browser,
}) => {
  const { context, user } = await loginAsNewUser(browser, {
    mustChangePassword: false,
  })
  const { session: otherSession, userId } = await loginElsewhere(password)
  const typesResponse = await adminRequest.get(apiUrl('/types'))
  const { permissionGroups } = (await typesResponse.json()) as TypeList

  const userGroupId = required(
    permissionGroups.find((group) => group.name === 'user'),
    'the user group',
  ).id

  const response = await adminRequest.put(apiUrl(`/admin/users/${userId}`), {
    data: {
      username,
      password: newPassword,
      status: 'active',
      permissionGroupId: userGroupId,
      mustChangePassword: false,
      loaded: {
        status: 'active',
        permissionGroupId: userGroupId,
        mustChangePassword: false,
        isSuper: false,
      },
    },
  })
  expect(response.status()).toBe(200)

  expect(await sessionStatus(user.request)).toBe('invalid')
  expect(await sessionStatus(otherSession)).toBe('invalid')
  // the admin's own session is not touched
  expect(await sessionStatus(adminRequest)).toBe('loggedIn')

  await otherSession.dispose()
  await context.close()
})
