import { type APIRequestContext, type Browser, expect } from '@playwright/test'
import { apiUrl } from './api'
import de from './i18n'
import { submitLogin } from './login'
import { waitForHydration } from './nuxt'

interface TypeList {
  permissionGroups: { id: number; name: string }[]
}

export const attendeePassword = 'E2e-Password-1234!'

// An attendee in the user group, who may take part (vote, sign up, report) but not manage anything, or a user of the
// group `permissionGroupName`, created through a request with the admin session. The test removes the user afterwards.
export const createAttendee = async (
  request: APIRequestContext,
  username: string,
  permissionGroupName = 'user',
) => {
  const typesResponse = await request.get(apiUrl('/types'))
  expect(typesResponse.status()).toBe(200)
  const { permissionGroups } = (await typesResponse.json()) as TypeList
  const userGroup = permissionGroups.find(
    (group) => group.name === permissionGroupName,
  )
  if (!userGroup) {
    throw new Error(
      `There is no permission group "${permissionGroupName}", has the seed run?`,
    )
  }

  const response = await request.post(apiUrl('/admin/users'), {
    data: {
      username,
      password: attendeePassword,
      permissionGroupId: userGroup.id,
      status: 'active',
      // a flagged attendee would be held on the profile until they chose a password of their own
      mustChangePassword: false,
    },
  })
  expect(response.status()).toBe(200)
}

// An attendee of createAttendee, who logs in through the page in a browser context of their own, which the caller
// closes.
// A test removes the user afterwards, so it names it (`username`, e.g. by `uniqueName()`) in a way its cleanup finds,
// even when the login fails: the user exists as soon as the request returned, the context is closed here when the login
// throws.
export const loginAsAttendee = async (
  browser: Browser,
  request: APIRequestContext,
  path: string,
  username: string,
  permissionGroupName = 'user',
) => {
  await createAttendee(request, username, permissionGroupName)

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  try {
    const attendee = await context.newPage()
    await attendee.goto(path)
    await waitForHydration(attendee)
    await submitLogin(attendee, username, attendeePassword)
    await expect(attendee.getByTestId('toast')).toContainText(de.login.success)
    // A page a logged out visitor may not see sends them to the start page, so it is opened again once logged in.
    if (
      new URL(attendee.url()).pathname !==
      new URL(path, attendee.url()).pathname
    ) {
      await attendee.goto(path)
      await waitForHydration(attendee)
    }
    return { context, attendee, username }
  } catch (error) {
    await context.close()
    throw error
  }
}
